import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemoryPeopleRepository } from "../../test/support/in-memory-people-repository";
import { StoreError, type PeopleRepository } from "../data/people-repository";
import { NotFoundError, ValidationError } from "../domain/errors";
import { METRIC_IDS, assess } from "../domain/rubric";
import * as people from "./people-service";

let repository: PeopleRepository;

beforeEach(() => {
  repository = createInMemoryPeopleRepository();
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
  it("starts with an empty roster", async () => {
    await expect(people.listPeople(repository)).resolves.toEqual([]);
  });

  it("creates a person, trims input, and stores it in the repository", async () => {
    const now = new Date("2026-03-01T09:00:00.000Z");
    const person = await people.createPerson(
      { name: "  Maya Okafor ", role: "  Designer " },
      now,
      repository,
    );

    expect(person.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(person).toMatchObject({
      name: "Maya Okafor",
      role: "Designer",
      createdAt: "2026-03-01T09:00:00.000Z",
      updatedAt: "2026-03-01T09:00:00.000Z",
      evaluation: null,
    });

    await expect(repository.list()).resolves.toEqual([person]);
  });

  it("rejects invalid people without writing anything", async () => {
    await expect(people.createPerson({ name: "", role: "" }, new Date(), repository)).rejects.toBeInstanceOf(
      ValidationError,
    );
    const insertSpy = vi.spyOn(repository, "insert");
    await expect(people.createPerson({ name: "Ada", role: " " }, new Date(), repository)).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(insertSpy).not.toHaveBeenCalled();
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("lists people sorted by name, case-insensitively", async () => {
    await people.createPerson({ name: "zoe", role: "Dev" }, new Date(), repository);
    await people.createPerson({ name: "Amara", role: "PM" }, new Date(), repository);
    await people.createPerson({ name: "ben", role: "Ops" }, new Date(), repository);

    const names = (await people.listPeople(repository)).map((person) => person.name);
    expect(names).toEqual(["Amara", "ben", "zoe"]);
  });

  it("finds a person by id and reports missing ones", async () => {
    const created = await people.createPerson({ name: "Luca", role: "Developer" }, new Date(), repository);

    await expect(people.findPerson(created.id, repository)).resolves.toEqual(created);
    await expect(people.findPerson("missing", repository)).resolves.toBeNull();
    await expect(people.getPerson(created.id, repository)).resolves.toEqual(created);
    await expect(people.getPerson("missing", repository)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("updates name and role while preserving the evaluation", async () => {
    const created = await people.createPerson(
      { name: "Luca", role: "Developer" },
      new Date("2026-03-01T09:00:00.000Z"),
      repository,
    );
    const evaluated = await people.saveEvaluation(
      created.id,
      evaluationInput(),
      new Date("2026-03-02T09:00:00.000Z"),
      repository,
    );
    const updated = await people.updatePerson(
      created.id,
      { name: "Luca Reyes", role: "Tech Lead" },
      new Date("2026-03-03T09:00:00.000Z"),
      repository,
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
    await expect(
      people.updatePerson("nope", { name: "A", role: "B" }, new Date(), repository),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(people.deletePerson("nope", repository)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("deletes a person", async () => {
    const first = await people.createPerson({ name: "Ada", role: "Writer" }, new Date(), repository);
    const second = await people.createPerson({ name: "Sam", role: "Editor" }, new Date(), repository);

    await people.deletePerson(first.id, repository);

    await expect(people.listPeople(repository)).resolves.toEqual([second]);
    await expect(people.deletePerson(first.id, repository)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("saves an evaluation and computes a role-fit assessment from it", async () => {
    const created = await people.createPerson({ name: "Priya", role: "Analyst" }, new Date(), repository);
    const saved = await people.saveEvaluation(
      created.id,
      evaluationInput(),
      new Date("2026-03-04T12:30:00.000Z"),
      repository,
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
    const created = await people.createPerson({ name: "Priya", role: "Analyst" }, new Date(), repository);
    const updateSpy = vi.spyOn(repository, "update");

    await expect(
      people.saveEvaluation(created.id, { scores: { followThrough: 9 } }, new Date(), repository),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(updateSpy).not.toHaveBeenCalled();

    await expect(
      people.saveEvaluation("missing", evaluationInput(), new Date(), repository),
    ).rejects.toBeInstanceOf(NotFoundError);

    const unchanged = await people.getPerson(created.id, repository);
    expect(unchanged.evaluation).toBeNull();
  });

  it("clears an evaluation", async () => {
    const created = await people.createPerson({ name: "Noah", role: "Researcher" }, new Date(), repository);
    await people.saveEvaluation(created.id, evaluationInput(), new Date(), repository);
    const cleared = await people.clearEvaluation(created.id, new Date(), repository);

    expect(cleared.evaluation).toBeNull();
    await expect(people.clearEvaluation("missing", new Date(), repository)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("keeps every write when requests overlap", async () => {
    const creates = Array.from({ length: 12 }, (_, index) =>
      people.createPerson(
        { name: `Person ${String(index).padStart(2, "0")}`, role: "Member" },
        new Date(),
        repository,
      ),
    );
    const created = await Promise.all(creates);
    expect(new Set(created.map((person) => person.id)).size).toBe(12);

    await Promise.all(
      created.map((person) =>
        people.saveEvaluation(person.id, evaluationInput(), new Date(), repository),
      ),
    );
    const roster = await people.listPeople(repository);
    expect(roster).toHaveLength(12);
    expect(roster.every((person) => person.evaluation !== null)).toBe(true);
  });

  it("only stores the ten rubric metrics", async () => {
    const created = await people.createPerson({ name: "Ivy", role: "Generalist" }, new Date(), repository);
    const saved = await people.saveEvaluation(created.id, evaluationInput(), new Date(), repository);
    expect(Object.keys(saved.evaluation!.scores).sort()).toEqual([...METRIC_IDS].sort());
  });

  it("propagates repository failures instead of pretending the write succeeded", async () => {
    const failure = new StoreError("Firestore unavailable");
    vi.spyOn(repository, "list").mockRejectedValueOnce(failure);
    await expect(people.listPeople(repository)).rejects.toBe(failure);

    vi.spyOn(repository, "insert").mockRejectedValueOnce(failure);
    await expect(
      people.createPerson({ name: "Ada", role: "Writer" }, new Date(), repository),
    ).rejects.toBe(failure);
  });
});
