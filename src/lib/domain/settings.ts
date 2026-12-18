import { ValidationError } from "./errors";

export const FEATURE_IDS = [
  "home",
  "shortcuts",
  "people",
  "tasks",
  "projects",
  "notes",
  "calendar",
] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

export const DEFAULT_FEATURE_ORDER: readonly FeatureId[] = FEATURE_IDS;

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
    description: "Top shortcuts, tasks due today, and this week's calendar.",
    href: "/",
    exactPaths: ["/"],
    matchPrefixes: [],
  },
  {
    id: "shortcuts",
    name: "Shortcuts",
    description: "Curated list of your most visited sites, ranked by visits.",
    href: "/shortcuts",
    exactPaths: ["/shortcuts"],
    matchPrefixes: ["/shortcuts"],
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
    id: "projects",
    name: "Projects",
    description: "Projects with people-assigned roles, tasks, and their own calendar.",
    href: "/projects",
    exactPaths: ["/projects"],
    matchPrefixes: ["/projects"],
  },
  {
    id: "notes",
    name: "Sticky notes",
    description: "Colorful board of quick notes with the same tags as tasks.",
    href: "/notes",
    exactPaths: ["/notes"],
    matchPrefixes: ["/notes"],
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
  featureOrder: FeatureId[];
  updatedAt: string | null;
}

export interface WorkspaceSettingsDraft {
  hiddenFeatures: FeatureId[];
  featureOrder: FeatureId[];
}

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  hiddenFeatures: [],
  featureOrder: [...DEFAULT_FEATURE_ORDER],
  updatedAt: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isFeatureId(value: unknown): value is FeatureId {
  return typeof value === "string" && (FEATURE_IDS as readonly string[]).includes(value);
}

/**
 * Normalizes a feature order: removes duplicates, keeps known ids, and appends
 * any missing features in their default order. Legacy settings documents that
 * predate ordering therefore read back as the original nav order.
 */
export function orderFeatures(input: readonly FeatureId[]): FeatureId[] {
  const ordered: FeatureId[] = [];
  for (const id of input) {
    if (!ordered.includes(id)) {
      ordered.push(id);
    }
  }
  for (const id of FEATURE_IDS) {
    if (!ordered.includes(id)) {
      ordered.push(id);
    }
  }
  return ordered;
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

  const rawOrder = source.featureOrder;
  const featureOrder: FeatureId[] = [];
  if (rawOrder !== undefined) {
    if (!Array.isArray(rawOrder)) {
      errors.featureOrder = "Feature order must be a list of feature ids.";
    } else {
      for (const entry of rawOrder) {
        if (!isFeatureId(entry)) {
          errors.featureOrder = `Unknown feature "${String(entry)}".`;
          continue;
        }
        if (featureOrder.includes(entry)) {
          errors.featureOrder = `Feature order cannot repeat "${entry}".`;
          continue;
        }
        featureOrder.push(entry);
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new ValidationError(errors);
  }
  return {
    hiddenFeatures,
    featureOrder: rawOrder === undefined ? [...DEFAULT_FEATURE_ORDER] : orderFeatures(featureOrder),
  };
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
