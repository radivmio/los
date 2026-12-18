"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { FeatureId, WorkspaceSettings } from "@/lib/domain/settings";

type WorkspaceSettingsUpdate = Pick<WorkspaceSettings, "hiddenFeatures" | "featureOrder">;

interface WorkspaceSettingsContextValue extends WorkspaceSettingsUpdate {
  applySettings: (settings: WorkspaceSettingsUpdate) => void;
}

const WorkspaceSettingsContext = createContext<WorkspaceSettingsContextValue | null>(null);

interface WorkspaceSettingsProviderProps {
  hiddenFeatures: FeatureId[];
  featureOrder: FeatureId[];
  children: ReactNode;
}

/**
 * Keeps the sidebar and archived-feature banner in sync with Settings saves.
 * The server layout seeds the state; Settings saves update it immediately so
 * the shell never waits on router.refresh() to drop an archived feature.
 */
export function WorkspaceSettingsProvider({
  hiddenFeatures,
  featureOrder,
  children,
}: WorkspaceSettingsProviderProps) {
  const [state, setState] = useState<WorkspaceSettingsUpdate>(() => ({
    hiddenFeatures: [...hiddenFeatures],
    featureOrder: [...featureOrder],
  }));

  const applySettings = useCallback((settings: WorkspaceSettingsUpdate) => {
    setState({
      hiddenFeatures: [...settings.hiddenFeatures],
      featureOrder: [...settings.featureOrder],
    });
  }, []);

  const value = useMemo<WorkspaceSettingsContextValue>(
    () => ({
      hiddenFeatures: state.hiddenFeatures,
      featureOrder: state.featureOrder,
      applySettings,
    }),
    [state, applySettings],
  );

  return (
    <WorkspaceSettingsContext.Provider value={value}>
      {children}
    </WorkspaceSettingsContext.Provider>
  );
}

/** Returns the live shell settings, or null when rendered outside the provider. */
export function useWorkspaceSettings(): WorkspaceSettingsContextValue | null {
  return useContext(WorkspaceSettingsContext);
}
