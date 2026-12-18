# LifeOS desktop shell (Electron)

The desktop app is a thin Electron wrapper around the existing Next.js server.
Nothing in `src/` changes: the shell starts the bundled production server on a
free loopback port and loads it in a `BrowserWindow`.

## How it works

- `next.config.ts` sets `output: "standalone"`, so `next build` emits a
  runnable server at `.next/standalone/server.js`.
- `scripts/build-electron.mjs` runs the build, copies `.next/static` and
  `public/` into the standalone folder, and compiles `electron/*.ts` to
  `dist-electron/` with `electron/tsconfig.json`.
- `electron/main.ts` picks an ephemeral port with `findFreePort`, spawns
  `server.js` using the Electron binary in Node mode (`ELECTRON_RUN_AS_NODE=1`),
  waits for it to answer, then opens the window.
- `electron/lib/url-policy.ts` keeps same-origin navigation in the app and sends
  every other `http(s)`, `mailto:`, and `tel:` link to the system browser via
  `shell.openExternal`. `javascript:`, `data:`, `file:`, and `about:` targets
  are refused.
- `electron/preload.ts` exposes only `window.lifeos = { desktop, platform }`.
  Context isolation is on, Node integration is off, and the renderer is
  sandboxed.
- Closing the last window stops the server child process before exiting.

## Commands

| Command | What it does |
| --- | --- |
| `npm run electron:prepare` | Build Next standalone output + compile Electron sources |
| `npm run electron:start` | `electron:prepare`, then launch the app |
| `npm run electron:package` | `electron:prepare`, then `electron-builder` into `release/` |

Requirements: Node 20+, and for packaged builds `electron-builder`'s platform
tooling. On a fresh clone run `node node_modules/electron/install.js` once if
your package manager skipped Electron's postinstall binary download.

## Packaging layout

`package.json` → `build` config:

- `files`: `dist-electron/**/*` + `package.json`
- `afterPack`: `scripts/after-pack.mjs` copies `.next/standalone` (including its
  root `node_modules`) into `resources/app/`, replacing the folder. It cannot
  use `extraResources` because electron-builder filters out a root-level
  `node_modules` directory from copied resource folders, which leaves the
  packaged `server.js` unable to resolve `next`.
- Windows NSIS, macOS DMG, Linux AppImage

`resolveServerEntry` picks `.next/standalone/server.js` while unpackaged and
`resources/app/server.js` when packaged, so `app.isPackaged` covers both.

## Known limits

- `src/lib/git-commit.ts` shells out to `git`; inside a packaged app there is no
  checkout, so the sidebar footer shows `unknown`. Harmless.
- The shell binds `127.0.0.1` only — the local server is not reachable from
  other machines.
- Update checking lives in the bundled server (`GET /api/updates` compares
  `package.json` `version` with the latest GitHub release; Settings shows the
  result and links to the release page). Downloading and installing the new
  build automatically and code signing are not configured.
