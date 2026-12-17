import { describe, expect, it } from "vitest";
import {
  BANDWIDTH_GUARDRAIL_NOTE,
  HIGH_SCORE_THRESHOLD,
  INDEPENDENCE_METRICS,
  METRIC_IDS,
  RELIABILITY_METRICS,
  ROLE_PROFILES,
  RUBRIC_METRICS,
  assess,
  bandFor,
  isMetricId,
  isValidScore,
  selectProfile,
  type MetricScores,
} from "./rubric";

function scores(overrides: Partial<MetricScores> = {}): MetricScores {
  return {
    followThrough: 3,
    earlyWarning: 3,
    outputCare: 3,
    selfDirection: 3,
    carryVsDrag: 3,
    roleFitSkill: 3,
    coachability: 3,
    creditBlame: 3,
    costFairness: 3,
    currentBandwidth: 3,
    ...overrides,
  };
}

describe("rubric definition", () => {
  it("defines the 10 metrics in order with unique ids", () => {
    expect(RUBRIC_METRICS).toHaveLength(10);
    expect(RUBRIC_METRICS.map((metric) => metric.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(new Set(RUBRIC_METRICS.map((metric) => metric.id)).size).toBe(10);
    expect(RUBRIC_METRICS.map((metric) => metric.id)).toEqual([...METRIC_IDS]);
  });

  it("gives every metric a name, question, and 5-anchor", () => {
    for (const metric of RUBRIC_METRICS) {
      expect(metric.name.length).toBeGreaterThan(0);
      expect(metric.question.endsWith("?")).toBe(true);
      expect(metric.whatA5LooksLike.length).toBeGreaterThan(0);
    }
  });

  it("matches the PDF's composite groupings", () => {
    const numbersFor = (ids: readonly string[]) =>
      ids.map((id) => RUBRIC_METRICS.find((metric) => metric.id === id)?.number);

    expect(numbersFor(RELIABILITY_METRICS)).toEqual([1, 2, 3, 5, 8]);
    expect(numbersFor(INDEPENDENCE_METRICS)).toEqual([4, 6]);
  });

  it("exposes the four role profiles", () => {
    expect(ROLE_PROFILES.map((profile) => profile.name)).toEqual([
      "Core / Co-Owner",
      "Executor",
      "Specialist / Consultant",
      "Contained Support",
    ]);
  });
});

describe("guards", () => {
  it("recognizes valid metric ids", () => {
    expect(isMetricId("followThrough")).toBe(true);
    expect(isMetricId("vibes")).toBe(false);
  });

  it("accepts only whole numbers from 1 to 5", () => {
    for (const value of [1, 2, 3, 4, 5]) {
      expect(isValidScore(value)).toBe(true);
    }
    for (const value of [0, 6, 3.5, -1, NaN, "4", null, undefined]) {
      expect(isValidScore(value)).toBe(false);
    }
  });

  it("treats 3.5 as the high band boundary", () => {
    expect(HIGH_SCORE_THRESHOLD).toBe(3.5);
    expect(bandFor(3.49)).toBe("lower");
    expect(bandFor(3.5)).toBe("high");
    expect(bandFor(5)).toBe("high");
  });
});

describe("assess", () => {
  it("computes reliability from metrics 1, 2, 3, 5, 8", () => {
    const result = assess(
      scores({
        followThrough: 5,
        earlyWarning: 5,
        outputCare: 4,
        carryVsDrag: 5,
        creditBlame: 5,
        // Metrics outside the reliability composite must not move it.
        selfDirection: 1,
        roleFitSkill: 1,
        coachability: 1,
        costFairness: 1,
        currentBandwidth: 1,
      }),
    );
    expect(result.reliability).toBe(4.8);
  });

  it("computes independence & skill from metrics 4 and 6", () => {
    const result = assess(
      scores({
        followThrough: 1,
        earlyWarning: 1,
        outputCare: 1,
        carryVsDrag: 1,
        creditBlame: 1,
        selfDirection: 5,
        roleFitSkill: 4,
      }),
    );
    expect(result.independence).toBe(4.5);
  });

  it("rounds composite scores to two decimals", () => {
    const result = assess(
      scores({
        followThrough: 4,
        earlyWarning: 4,
        outputCare: 4,
        carryVsDrag: 4,
        creditBlame: 5, // reliability 4.2
        selfDirection: 4,
        roleFitSkill: 5, // independence 4.5
        coachability: 4,
        costFairness: 5,
        currentBandwidth: 4, // overall 4.3
      }),
    );
    expect(result.reliability).toBe(4.2);
    expect(result.independence).toBe(4.5);
    expect(result.overallAverage).toBe(4.3);
  });

  it("assigns Core / Co-Owner to high reliability + high independence", () => {
    const result = assess(
      scores({
        followThrough: 5,
        earlyWarning: 4,
        outputCare: 5,
        carryVsDrag: 4,
        creditBlame: 5,
        selfDirection: 4,
        roleFitSkill: 5,
      }),
    );
    expect(result.profile.id).toBe("core-co-owner");
    expect(result.reliabilityBand).toBe("high");
    expect(result.independenceBand).toBe("high");
  });

  it("assigns Executor to high reliability + lower independence", () => {
    const result = assess(
      scores({
        followThrough: 5,
        earlyWarning: 4,
        outputCare: 5,
        carryVsDrag: 4,
        creditBlame: 5,
        selfDirection: 3,
        roleFitSkill: 3,
      }),
    );
    expect(result.profile.id).toBe("executor");
  });

  it("assigns Specialist / Consultant to lower reliability + high independence", () => {
    const result = assess(
      scores({
        followThrough: 3,
        earlyWarning: 2,
        outputCare: 4,
        carryVsDrag: 3,
        creditBlame: 3,
        selfDirection: 5,
        roleFitSkill: 4,
      }),
    );
    expect(result.profile.id).toBe("specialist-consultant");
    expect(result.reliability).toBe(3);
    expect(result.independence).toBe(4.5);
  });

  it("assigns Contained Support to lower reliability + lower independence", () => {
    const result = assess(
      scores({
        followThrough: 2,
        earlyWarning: 3,
        outputCare: 2,
        carryVsDrag: 3,
        creditBlame: 2,
        selfDirection: 2,
        roleFitSkill: 3,
      }),
    );
    expect(result.profile.id).toBe("contained-support");
  });

  it("counts an independence average of exactly 3.5 as high", () => {
    const result = assess(scores({ selfDirection: 3, roleFitSkill: 4 }));
    expect(result.independence).toBe(3.5);
    expect(result.independenceBand).toBe("high");
  });

  it("does not let bandwidth change either composite score", () => {
    const baseline = assess(
      scores({
        followThrough: 5,
        earlyWarning: 4,
        outputCare: 5,
        carryVsDrag: 4,
        creditBlame: 5,
        selfDirection: 4,
        roleFitSkill: 5,
        currentBandwidth: 5,
      }),
    );
    const depleted = assess(
      scores({
        followThrough: 5,
        earlyWarning: 4,
        outputCare: 5,
        carryVsDrag: 4,
        creditBlame: 5,
        selfDirection: 4,
        roleFitSkill: 5,
        currentBandwidth: 1,
      }),
    );
    expect(depleted.reliability).toBe(baseline.reliability);
    expect(depleted.independence).toBe(baseline.independence);
    expect(depleted.profile.id).toBe(baseline.profile.id);
  });

  it("raises the bandwidth guardrail at 2 or below only", () => {
    const atTwo = assess(scores({ currentBandwidth: 2 }));
    expect(atTwo.lowBandwidth).toBe(true);
    expect(atTwo.bandwidthNote).toBe(BANDWIDTH_GUARDRAIL_NOTE);

    const atThree = assess(scores({ currentBandwidth: 3 }));
    expect(atThree.lowBandwidth).toBe(false);
    expect(atThree.bandwidthNote).toBeNull();
  });
});

describe("selectProfile", () => {
  it("resolves every band combination to a distinct profile", () => {
    const ids = new Set([
      selectProfile("high", "high").id,
      selectProfile("high", "lower").id,
      selectProfile("lower", "high").id,
      selectProfile("lower", "lower").id,
    ]);
    expect(ids.size).toBe(4);
  });
});
