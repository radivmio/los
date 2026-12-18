import { contextBridge, ipcRenderer } from "electron";

const UPDATE_STATE_CHANNEL = "lifeos:update:state";

/**
 * Minimal bridge so the web app can detect the desktop shell and drive the
 * updater. No Node APIs, filesystem access, or arbitrary IPC channels are
 * exposed to the renderer.
 */
contextBridge.exposeInMainWorld("lifeos", {
  desktop: true,
  platform: process.platform,
  updater: {
    getState: () => ipcRenderer.invoke("lifeos:update:get-state"),
    check: () => ipcRenderer.invoke("lifeos:update:check"),
    install: () => ipcRenderer.send("lifeos:update:install"),
    onState: (listener: (state: unknown) => void) => {
      const handler = (_event: unknown, state: unknown): void => listener(state);
      ipcRenderer.on(UPDATE_STATE_CHANNEL, handler);
      return () => {
        ipcRenderer.removeListener(UPDATE_STATE_CHANNEL, handler);
      };
    },
  },
});
