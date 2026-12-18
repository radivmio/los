import { contextBridge } from "electron";

/**
 * Minimal bridge so the web app can detect the desktop shell. No Node APIs,
 * filesystem access, or IPC channels are exposed to the renderer.
 */
contextBridge.exposeInMainWorld("lifeos", {
  desktop: true,
  platform: process.platform,
});
