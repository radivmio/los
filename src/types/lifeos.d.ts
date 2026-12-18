import type { DesktopUpdateState } from "../../electron/lib/update-controller";

export interface LifeosUpdaterBridge {
  getState(): Promise<DesktopUpdateState>;
  check(): Promise<DesktopUpdateState>;
  install(): void;
  onState(listener: (state: DesktopUpdateState) => void): () => void;
}

export interface LifeosBridge {
  desktop: boolean;
  platform: string;
  updater?: LifeosUpdaterBridge;
}

declare global {
  interface Window {
    lifeos?: LifeosBridge;
  }
}
