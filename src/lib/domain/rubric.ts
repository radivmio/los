/**
 * Teammate Reliability & Role-Fit rubric.
 *
 * Source: "Role-Fit & Execution Framework — Teammate Reliability & Role-Fit
 * Rubric" (10 metrics, scored 1–5; two composite numbers; four role profiles).
 */

export const METRIC_IDS = [
  "followThrough",
  "earlyWarning",
  "outputCare",
  "selfDirection",
  "carryVsDrag",
  "roleFitSkill",
  "coachability",
  "creditBlame",
  "costFairness",
  "currentBandwidth",
] as const;

export type MetricId = (typeof METRIC_IDS)[number];
export type Score = 1 | 2 | 3 | 4 | 5;
export type MetricScores = Record<MetricId, Score>;

export interface RubricMetric {
  id: MetricId;
  number: number;
  name: string;
  question: string;
  whatA5LooksLike: string;
}

export const RUBRIC_METRICS: readonly RubricMetric[] = [
  {
    id: "followThrough",
    number: 1,
    name: "Follow-Through",
    question: "Do they actually do what they said they would, on time?",
    whatA5LooksLike:
      "You do not have to chase them; it shows up finished before the deadline.",
  },
  {
    id: "earlyWarning",
    number: 2,
    name: "Early Warning",
    question: "When stuck or busy, do they tell you early?",
    whatA5LooksLike:
      "Flags a problem 2 days out, not 2 hours before submission.",
  },
  {
    id: "outputCare",
    number: 3,
    name: "Output Care",
    question: "Is their finished work usable without rewriting it?",
    whatA5LooksLike:
      "Clean, accurate, and thoughtful — ready to integrate as-is.",
  },
  {
    id: "selfDirection",
    number: 4,
    name: "Self-Direction",
    question: "Can they work without a step-by-step script?",
    whatA5LooksLike: "You give them the goal; they figure out the steps.",
  },
  {
    id: "carryVsDrag",
    number: 5,
    name: "Carry vs. Drag",
    question: "Do they lift the group or add coordination overhead?",
    whatA5LooksLike:
      "Being in a group with them saves you time and energy.",
  },
  {
    id: "roleFitSkill",
    number: 6,
    name: "Role Fit / Skill",
    question: "What is the one thing they are genuinely strong at?",
    whatA5LooksLike:
      "Clear spike (design, writing, coding, presenting, logistics, organizing).",
  },
  {
    id: "coachability",
    number: 7,
    name: "Coachability",
    question: "How do they react when you give direct feedback?",
    whatA5LooksLike:
      "Adjusts without getting defensive, shutting down, or taking it personally.",
  },
  {
    id: "creditBlame",
    number: 8,
    name: "Credit & Blame",
    question: "Do they own mistakes and share wins?",
    whatA5LooksLike:
      'Says "my bad, I will fix it" instead of deflecting or ghosting.',
  },
  {
    id: "costFairness",
    number: 9,
    name: "Cost & Fairness",
    question: "Do they carry their share of expenses and grunt work?",
    whatA5LooksLike:
      "Chips in fairly for prints, supplies, and tasks without being reminded.",
  },
  {
    id: "currentBandwidth",
    number: 10,
    name: "Current Bandwidth",
    question: "Do they actually have room for this right now?",
    whatA5LooksLike:
      "Not already buried under other deadlines, work, or personal load.",
  },
];

/** Reliability composite: average of metrics #1, #2, #3, #5, #8. */
export const RELIABILITY_METRICS: readonly MetricId[] = [
  "followThrough",
  "earlyWarning",
  "outputCare",
  "carryVsDrag",
  "creditBlame",
];

/** Independence & Skill composite: average of metrics #4 and #6. */
export const INDEPENDENCE_METRICS: readonly MetricId[] = [
  "selfDirection",
  "roleFitSkill",
];

export const BANDWIDTH_METRIC: MetricId = "currentBandwidth";

/** Averages at or above this value count as "high" on the 1–5 scale. */
export const HIGH_SCORE_THRESHOLD = 3.5;

/** Bandwidth of 2 or below triggers the rubric's guardrail. */
export const LOW_BANDWIDTH_THRESHOLD = 2;

export const MIN_SCORE = 1;
export const MAX_SCORE = 5;

export type Band = "high" | "lower";

export type ProfileId =
  | "core-co-owner"
  | "executor"
  | "specialist-consultant"
  | "contained-support";

export interface RoleProfile {
  id: ProfileId;
  name: string;
  reliability: Band;
  independence: Band;
  tasksAndBoundaries: string;
}

export const ROLE_PROFILES: readonly RoleProfile[] = [
  {
    id: "core-co-owner",
    name: "Core / Co-Owner",
    reliability: "high",
    independence: "high",
    tasksAndBoundaries:
      "Ambiguous, high-stakes parts of the task where failure affects the whole output.",
  },
  {
    id: "executor",
    name: "Executor",
    reliability: "high",
    independence: "lower",
    tasksAndBoundaries:
      "Clearly defined, checklist-style deliverables with examples. Thrives when instructions are crisp.",
  },
  {
    id: "specialist-consultant",
    name: "Specialist / Consultant",
    reliability: "lower",
    independence: "high",
    tasksAndBoundaries:
      "Keep off the critical path. Assign isolated, high-impact tasks (design, pitch, ideas) with an early internal deadline.",
  },
  {
    id: "contained-support",
    name: "Contained Support",
    reliability: "lower",
    independence: "lower",
    tasksAndBoundaries:
      "Low-risk, easily replaceable tasks (errands, printing, basic formatting, prop setup) so the project still ships if dropped.",
  },
] as const;

export const BANDWIDTH_GUARDRAIL_NOTE =
  "Current Bandwidth is low. Check it before assigning a heavy role — even a reliable teammate drops the ball when running on empty.";

export interface Assessment {
  reliability: number;
  independence: number;
  overallAverage: number;
  reliabilityBand: Band;
  independenceBand: Band;
  profile: RoleProfile;
  lowBandwidth: boolean;
  bandwidthNote: string | null;
}

export function isMetricId(value: string): value is MetricId {
  return (METRIC_IDS as readonly string[]).includes(value);
}

export function isValidScore(value: unknown): value is Score {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_SCORE &&
    value <= MAX_SCORE
  );
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function mean(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function bandFor(score: number): Band {
  return score >= HIGH_SCORE_THRESHOLD ? "high" : "lower";
}

export function selectProfile(reliability: Band, independence: Band): RoleProfile {
  const profile = ROLE_PROFILES.find(
    (candidate) =>
      candidate.reliability === reliability &&
      candidate.independence === independence,
  );
  if (!profile) {
    throw new Error(
      `No role profile for reliability="${reliability}" independence="${independence}"`,
    );
  }
  return profile;
}

export function assess(scores: MetricScores): Assessment {
  const reliabilityRaw = mean(RELIABILITY_METRICS.map((id) => scores[id]));
  const independenceRaw = mean(INDEPENDENCE_METRICS.map((id) => scores[id]));
  const overallRaw = mean(METRIC_IDS.map((id) => scores[id]));

  const reliability = roundTo(reliabilityRaw, 2);
  const independence = roundTo(independenceRaw, 2);
  const reliabilityBand = bandFor(reliability);
  const independenceBand = bandFor(independence);
  const lowBandwidth = scores[BANDWIDTH_METRIC] <= LOW_BANDWIDTH_THRESHOLD;

  return {
    reliability,
    independence,
    overallAverage: roundTo(overallRaw, 2),
    reliabilityBand,
    independenceBand,
    profile: selectProfile(reliabilityBand, independenceBand),
    lowBandwidth,
    bandwidthNote: lowBandwidth ? BANDWIDTH_GUARDRAIL_NOTE : null,
  };
}
