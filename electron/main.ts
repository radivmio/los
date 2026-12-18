import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { app, BrowserWindow, dialog, Menu, shell } from "electron";
import { resolveServerEntry } from "./lib/paths";
import { findFreePort } from "./lib/ports";
import { waitForServer } from "./lib/readiness";
import { buildServerEnv, SERVER_HOST } from "./lib/server-env";
import { classifyNavigation } from "./lib/url-policy";

interface RunningServer {
  origin: string;
  stop: () => Promise<void>;
}

let mainWindow: BrowserWindow | null = null;
let runningServer: RunningServer | null = null;
let shuttingDown = false;

/** Spawns the bundled Next server on a free loopback port and waits for it. */
async function startServer(): Promise<RunningServer> {
  const port = await findFreePort();
  const entry = resolveServerEntry({
    isPackaged: app.isPackaged,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
  });

  const child: ChildProcess = spawn(process.execPath, [entry], {
    cwd: path.dirname(entry),
    env: buildServerEnv(process.env, port),
    stdio: ["ignore", "pipe", "pipe"],
  });

  const stderrTail: string[] = [];

  child.stdout?.on("data", (chunk: Buffer) => {
    process.stdout.write(`[lifeos] ${chunk.toString()}`);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    process.stderr.write(`[lifeos] ${text}`);
    stderrTail.push(text);
    if (stderrTail.length > 8) {
      stderrTail.shift();
    }
  });

  const origin = `http://${SERVER_HOST}:${port}`;

  try {
    await waitForServer(origin);
  } catch (error) {
    child.kill();
    const detail = error instanceof Error ? error.message : String(error);
    const serverOutput = stderrTail.join("").trim();
    throw new Error(
      serverOutput.length > 0 ? `${detail}\n\n${serverOutput}` : detail,
    );
  }

  return {
    origin,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) {
          resolve();
          return;
        }
        child.once("exit", () => resolve());
        child.kill();
      }),
  };
}

function createWindow(origin: string): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "LifeOS",
    backgroundColor: "#0f0d1f",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.once("ready-to-show", () => {
    window.show();
  });

  const routeNavigation = (
    event: { preventDefault: () => void },
    url: string,
  ): void => {
    const decision = classifyNavigation(url, origin);
    if (decision.type === "allow") {
      return;
    }
    event.preventDefault();
    if (decision.type === "external") {
      void shell.openExternal(decision.url);
    }
  };

  // Shortcuts render as `target="_blank"` anchors, so both the window-open and
  // navigation paths have to funnel off-origin URLs to the system browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    const decision = classifyNavigation(url, origin);
    if (decision.type === "external") {
      void shell.openExternal(decision.url);
    }
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", routeNavigation);
  window.webContents.on("will-redirect", routeNavigation);

  window.on("closed", () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  void window.loadURL(origin);
  return window;
}

async function shutdown(exitCode = 0): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  const server = runningServer;
  runningServer = null;
  if (server) {
    await server.stop();
  }

  app.exit(exitCode);
}

function reportStartupFailure(error: unknown): void {
  const detail = error instanceof Error ? error.message : String(error);
  dialog.showErrorBox(
    "LifeOS could not start",
    `${detail}\n\nReinstall LifeOS from the latest release and try again.`,
  );
  void shutdown(1);
}

async function bootstrap(): Promise<void> {
  if (app.isPackaged) {
    Menu.setApplicationMenu(null);
  }

  runningServer = await startServer();
  mainWindow = createWindow(runningServer.origin);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.on("window-all-closed", () => {
    void shutdown(0);
  });

  void app.whenReady().then(bootstrap).catch(reportStartupFailure);
}
