import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StoreError, peopleFilePath } from "../data/people-store";
import { NotFoundError, ValidationError } from "../domain/errors";
import { METRIC_IDS, assess } from "../domain/rubric";
import * as people from "./people-service";

let tempDir: string;
const originalDataDir = process.env.LIFEOS_DATA_DIR;

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), "lifeos-people-"));
  process.env.LIFEOS_DATA_DIR = tempDir;
});

afterEach(async () => {
  if (originalDataDir === undefined) {
    delete process.env.LIFEOS_DATA_DIR;
  } else {
    process.env.LIFEOS_DATA_DIR = originalDataDir;
  }
  await rm(tempDir, { recursive: true, force: true });
});

function evaluationInput(overrides: Record<string, unknown> = {}) {
  const scores = {
    followThrough: 5,
    earlyWarning: 4,
    outputCare: 5,
    selfDirection: 4,
    carryVsDrag: 4,
    roleFitSkill: 5,
    coachability: 4,
    creditBlame: 5,
    costFairness: 4,
    currentBandwidth: 3,
  };
  return { scores, bestSkill: "Prototyping", notes: "Great in a crunch.", ...overrides };
}

describe("people service", () => {
  it("starts with an empty roster and no data file", async () => {
    await expect(people.listPeople()).resolves.toEqual([]);
    await expect(readFile(peopleFilePath(), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("creates a person, trims input, and persists it to disk", async () => {
    const now = new Date("2026-03-01T09:00:00.000Z");
    const person = await people.createPerson({ name: "  Maya Okafor ", role: "  Designer " }, now);

    expect(person.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(person).toMatchObject({
      name: "Maya Okafor",
      role: "Designer",
      createdAt: "2026-03-01T09:00:00.000Z",
      updatedAt: "2026-03-01T09:00:00.000Z",
      evaluation: null,
    });

    const onDisk = JSON.parse(await readFile(peopleFilePath(), "utf8"));
    expect(onDisk.version).toBe(1);
    expect(onDisk.people).toEqual([person]);
  });

  it("rejects invalid people without writing anything", async () => {
    await expect(people.createPerson({ name: "", role: "" })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(people.listPeople()).resolves.toEqual([]);
  });

  it("lists people sorted by name, case-insensitively", async () => {
    await people.createPerson({ name: "zoe", role: "Dev" });
    await people.createPerson({ name: "Amara", role: "PM" });
    await people.createPerson({ name: "ben", role: "Ops" });

    const names = (await people.listPeople()).map((person) => person.name);
    expect(names).toEqual(["Amara", "ben", "zoe"]);
  });

  it("finds a person by id and reports missing ones", async () => {
    const created = await people.createPerson({ name: "Luca", role: "Developer" });

    await expect(people.findPerson(created.id)).resolves.toEqual(created);
    await expect(people.findPerson("missing")).resolves.toBeNull();
    await expect(people.getPerson(created.id)).resolves.toEqual(created);
    await expect(people.getPerson("missing")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("updates name and role while preserving the evaluation", async () => {
    const created = await people.createPerson(
      { name: "Luca", role: "Developer" },
      new Date("2026-03-01T09:00:00.000Z"),
    );
    const evaluated = await people.saveEvaluation(
      created.id,
      evaluationInput(),
      new Date("2026-03-02T09:00:00.000Z"),
    );
    const updated = await people.updatePerson(
      created.id,
      { name: "Luca Reyes", role: "Tech Lead" },
      new Date("2026-03-03T09:00:00.000Z"),
    );

    expect(updated).toMatchObject({
      id: created.id,
      name: "Luca Reyes",
      role: "Tech Lead",
      createdAt: created.createdAt,
      updatedAt: "2026-03-03T09:00:00.000Z",
      evaluation: evaluated.evaluation,
    });
  });

  it("throws NotFoundError when updating or deleting an unknown person", async () => {
    await expect(people.updatePerson("nope", { name: "A", role: "B" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(people.deletePerson("nope")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("deletes a person", async () => {
    const first = await people.createPerson({ name: "Ada", role: "Writer" });
    const second = await people.createPerson({ name: "Sam", role: "Editor" });

    await people.deletePerson(first.id);

    await expect(people.listPeople()).resolves.toEqual([second]);
    await expect(people.deletePerson(first.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("saves an evaluation and computes a role-fit assessment from it", async () => {
    const created = await people.createPerson({ name: "Priya", role: "Analyst" });
    const saved = await people.saveEvaluation(
      created.id,
      evaluationInput(),
      new Date("2026-03-04T12:30:00.000Z"),
    );

    expect(saved.evaluation).toEqual({
      scores: evaluationInput().scores,
      bestSkill: "Prototyping",
      notes: "Great in a crunch.",
      updatedAt: "2026-03-04T12:30:00.000Z",
    });
    expect(saved.updatedAt).toBe("2026-03-04T12:30:00.000Z");

    const assessment = assess(saved.evaluation!.scores);
    expect(assessment.reliability).toBe(4.6);
    expect(assessment.independence).toBe(4.5);
    expect(assessment.profile.id).toBe("core-co-owner");
  });

  it("validates an evaluation before touching storage", async () => {
    const created = await people.createPerson({ name: "Priya", role: "Analyst" });

    await expect(
      people.saveEvaluation(created.id, { scores: { followThrough: 9 } }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(people.saveEvaluation("missing", evaluationInput())).rejects.toBeInstanceOf(
      NotFoundError,
    );

    const unchanged = await people.getPerson(created.id);
    expect(unchanged.evaluation).toBeNull();
  });

  it("clears an evaluation", async () => {
    const created = await people.createPerson({ name: "Noah", role: "Researcher" });
    await people.saveEvaluation(created.id, evaluationInput());
    const cleared = await people.clearEvaluation(created.id);

    expect(cleared.evaluation).toBeNull();
    await expect(people.clearEvaluation("missing")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("keeps every write when requests overlap", async () => {
    const creates = Array.from({ length: 12 }, (_, index) =>
      people.createPerson({ name: `Person ${String(index).padStart(2, "0")}`, role: "Member" }),
    );
    const created = await Promise.all(creates);
    expect(new Set(created.map((person) => person.id)).size).toBe(12);

    await Promise.all(
      created.map((person) => people.saveEvaluation(person.id, evaluationInput())),
    );
    const roster = await people.listPeople();
    expect(roster).toHaveLength(12);
    expect(roster.every((person) => person.evaluation !== null)).toBe(true);
  });

  it("fails loudly when the data file is corrupted instead of overwriting it", async () => {
    await writeFile(path.join(tempDir, "people.json"), "{ not json", "utf8");
    await expect(people.listPeople()).rejects.toBeInstanceOf(StoreError);
    await expect(people.createPerson({ name: "Ada", role: "Writer" })).rejects.toBeInstanceOf(
      StoreError,
    );
    await expect(readFile(path.join(tempDir, "people.json"), "utf8")).resolves.toBe(
      "{ not json",
    );
  });

  it("rejects a data file with an unexpected shape", async () => {
    await writeFile(path.join(tempDir, "people.json"), JSON.stringify({ people: [42] }), "utf8");
    await expect(people.listPeople()).rejects.toBeInstanceOf(StoreError);
  });

  it("only stores the ten rubric metrics", async () => {
    const created = await people.createPerson({ name: "Ivy", role: "Generalist" });
    const saved = await people.saveEvaluation(created.id, evaluationInput());
    expect(Object.keys(saved.evaluation!.scores).sort()).toEqual([...METRIC_IDS].sort());
  });
});
