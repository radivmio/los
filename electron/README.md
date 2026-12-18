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
- `electron/preload.ts` exposes `window.lifeos = { desktop, platform, updater }`.
  `updater` has `getState`, `check`, `install`, and `onState`; those map to a
  fixed set of IPC channels and nothing else. Context isolation is on, Node
  integration is off, and the renderer is sandboxed.
- Closing the last window stops the server child process before exiting.

## Auto-updates

- `electron/lib/update-controller.ts` wraps `electron-updater`
  (`autoDownload = true`, `autoInstallOnAppQuit = true`), folds its events into
  one serializable state, and broadcasts each change to the window.
- In packaged builds `main.ts` checks 5 seconds after the window opens and every
  6 hours. A newer GitHub release downloads in the background; Settings →
  Updates shows progress and then a **Restart and install** button that calls
  `quitAndInstall`.
- IPC handlers only answer the main window's own `webContents`. Unpackaged
  builds return `status: "unsupported"`, and the Settings panel falls back to the
  `/api/updates` GitHub check.
- Releases need the `latest.yml` asset written by `electron-builder` (publish
  with `npm run electron:publish`, or upload `latest.yml` next to the installer).
  Manual uploads must use the filename in `latest.yml`'s `path` field
  (`LifeOS-Setup-<version>.exe`) or the updater will not find the artifact.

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

- The shell binds `127.0.0.1` only — the local server is not reachable from
  other machines.
- Auto-update works through `electron-updater`'s NSIS flow on Windows; macOS and
  Linux targets are configured but unsigned/untested, and code signing is not
  configured (SmartScreen warns on fresh installs).
- The sidebar footer reads the version from `package.json`; no git commands run
  at runtime anymore.
