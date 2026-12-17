import { ValidationError } from "./errors";

export const FEATURE_IDS = ["home", "people", "tasks", "calendar"] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

export interface FeatureDefinition {
  id: FeatureId;
  name: string;
  description: string;
  href: string;
  exactPaths: readonly string[];
  matchPrefixes: readonly string[];
}

export const FEATURES: readonly FeatureDefinition[] = [
  {
    id: "home",
    name: "Home",
    description: "Curated list of your most visited sites.",
    href: "/",
    exactPaths: ["/"],
    matchPrefixes: [],
  },
  {
    id: "people",
    name: "People",
    description: "Roster and role-fit evaluations built on the 10-metric rubric.",
    href: "/people",
    exactPaths: ["/people"],
    matchPrefixes: ["/people"],
  },
  {
    id: "tasks",
    name: "Tasks",
    description: "Inbox for capturing tasks with tags, time, energy, and due dates.",
    href: "/tasks",
    exactPaths: ["/tasks"],
    matchPrefixes: ["/tasks"],
  },
  {
    id: "calendar",
    name: "Calendar",
    description: "Month view of tasks by due date, built to host future features too.",
    href: "/calendar",
    exactPaths: ["/calendar"],
    matchPrefixes: ["/calendar"],
  },
];

export interface WorkspaceSettings {
  hiddenFeatures: FeatureId[];
  updatedAt: string | null;
}

export interface WorkspaceSettingsDraft {
  hiddenFeatures: FeatureId[];
}

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  hiddenFeatures: [],
  updatedAt: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isFeatureId(value: unknown): value is FeatureId {
  return typeof value === "string" && (FEATURE_IDS as readonly string[]).includes(value);
}

export function parseWorkspaceSettingsDraft(input: unknown): WorkspaceSettingsDraft {
  const source = isRecord(input) ? input : {};
  const errors: Record<string, string> = {};
  const raw = source.hiddenFeatures;
  if (!Array.isArray(raw)) {
    throw new ValidationError({
      hiddenFeatures: "Hidden features must be a list of feature ids.",
    });
  }

  const hiddenFeatures: FeatureId[] = [];
  for (const entry of raw) {
    if (!isFeatureId(entry)) {
      errors.hiddenFeatures = `Unknown feature "${String(entry)}".`;
      continue;
    }
    if (!hiddenFeatures.includes(entry)) {
      hiddenFeatures.push(entry);
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return { hiddenFeatures };
}

export function featureForPath(pathname: string): FeatureDefinition | null {
  return (
    FEATURES.find(
      (feature) =>
        feature.exactPaths.includes(pathname) ||
        feature.matchPrefixes.some(
          (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
        ),
    ) ?? null
  );
}
