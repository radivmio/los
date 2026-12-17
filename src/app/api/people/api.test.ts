import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as listPeopleRoute, POST as createPersonRoute } from "./route";
import {
  DELETE as deletePersonRoute,
  GET as getPersonRoute,
  PATCH as updatePersonRoute,
} from "./[id]/route";
import {
  DELETE as clearEvaluationRoute,
  PUT as saveEvaluationRoute,
} from "./[id]/evaluation/route";

let tempDir: string;
const originalDataDir = process.env.LIFEOS_DATA_DIR;

beforeEach(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), "lifeos-api-"));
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

function jsonRequest(method: string, body?: unknown): Request {
  return new Request("http://localhost/api/people", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function rawRequest(method: string, body: string): Request {
  return new Request("http://localhost/api/people", {
    method,
    headers: { "content-type": "application/json" },
    body,
  });
}

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function validEvaluation() {
  return {
    scores: {
      followThrough: 4,
      earlyWarning: 4,
      outputCare: 3,
      selfDirection: 3,
      carryVsDrag: 4,
      roleFitSkill: 3,
      coachability: 4,
      creditBlame: 4,
      costFairness: 3,
      currentBandwidth: 2,
    },
    bestSkill: "Organising",
    notes: "Steady executor.",
  };
}

async function createAda(): Promise<{ id: string; [key: string]: unknown }> {
  const response = await createPersonRoute(jsonRequest("POST", { name: "Ada", role: "Writer" }));
  const body = await response.json();
  return body.person;
}

describe("people API", () => {
  it("lists an empty roster", async () => {
    const response = await listPeopleRoute();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ people: [] });
  });

  it("creates a person and returns it in the list", async () => {
    const created = await createPersonRoute(
      jsonRequest("POST", { name: "  Ada Lovelace ", role: " Writer " }),
    );
    expect(created.status).toBe(201);
    const { person } = await created.json();
    expect(person).toMatchObject({ name: "Ada Lovelace", role: "Writer", evaluation: null });

    const list = await listPeopleRoute();
    await expect(list.json()).resolves.toEqual({ people: [person] });
  });

  it("rejects invalid people with field errors", async () => {
    const response = await createPersonRoute(jsonRequest("POST", { name: "", role: "" }));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields).toEqual({
      name: "Name is required.",
      role: "Role is required.",
    });
  });

  it("rejects malformed JSON bodies", async () => {
    const response = await createPersonRoute(rawRequest("POST", "{ nope"));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_JSON");
  });

  it("returns 404 with a stable code for unknown ids", async () => {
    const response = await getPersonRoute(jsonRequest("GET"), context("missing"));
    expect(response.status).toBe(404);
    const body = await response.json();
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("returns a person by id", async () => {
    const person = await createAda();
    const response = await getPersonRoute(jsonRequest("GET"), context(person.id));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ person });
  });

  it("updates a person's name and role", async () => {
    const person = await createAda();
    const response = await updatePersonRoute(
      jsonRequest("PATCH", { name: "Ada King", role: "Lead Writer" }),
      context(person.id),
    );
    expect(response.status).toBe(200);
    const { person: updated } = await response.json();
    expect(updated).toMatchObject({ id: person.id, name: "Ada King", role: "Lead Writer" });
  });

  it("validates updates and reports unknown ids", async () => {
    const person = await createAda();

    const invalid = await updatePersonRoute(
      jsonRequest("PATCH", { name: "Ada", role: "   " }),
      context(person.id),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error.fields.role).toBe("Role is required.");

    const missing = await updatePersonRoute(
      jsonRequest("PATCH", { name: "Ada", role: "Writer" }),
      context("missing"),
    );
    expect(missing.status).toBe(404);

    const malformed = await updatePersonRoute(rawRequest("PATCH", "nope"), context(person.id));
    expect(malformed.status).toBe(400);
  });

  it("deletes a person", async () => {
    const person = await createAda();

    const removed = await deletePersonRoute(jsonRequest("DELETE"), context(person.id));
    expect(removed.status).toBe(204);

    const after = await getPersonRoute(jsonRequest("GET"), context(person.id));
    expect(after.status).toBe(404);
  });

  it("saves an evaluation for a person", async () => {
    const person = await createAda();
    const response = await saveEvaluationRoute(
      jsonRequest("PUT", validEvaluation()),
      context(person.id),
    );
    expect(response.status).toBe(200);
    const { person: evaluated } = await response.json();
    expect(evaluated.evaluation).toMatchObject({
      scores: validEvaluation().scores,
      bestSkill: "Organising",
      notes: "Steady executor.",
    });
    expect(evaluated.evaluation.updatedAt).toEqual(expect.any(String));
  });

  it("rejects invalid evaluations with per-metric field errors", async () => {
    const person = await createAda();
    const response = await saveEvaluationRoute(
      jsonRequest("PUT", { scores: { ...validEvaluation().scores, outputCare: 7 } }),
      context(person.id),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields["scores.outputCare"]).toMatch(/1 to 5/);
  });

  it("returns 404 when evaluating an unknown person", async () => {
    const response = await saveEvaluationRoute(
      jsonRequest("PUT", validEvaluation()),
      context("missing"),
    );
    expect(response.status).toBe(404);
  });

  it("clears an evaluation", async () => {
    const person = await createAda();
    await saveEvaluationRoute(jsonRequest("PUT", validEvaluation()), context(person.id));

    const response = await clearEvaluationRoute(jsonRequest("DELETE"), context(person.id));
    expect(response.status).toBe(200);
    const { person: cleared } = await response.json();
    expect(cleared.evaluation).toBeNull();

    const missing = await clearEvaluationRoute(jsonRequest("DELETE"), context("missing"));
    expect(missing.status).toBe(404);
  });

  it("returns a 500 envelope when storage fails unexpectedly", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // A directory where the data file should be makes the read fail with EISDIR.
    await mkdir(path.join(tempDir, "people.json"), { recursive: true });

    const response = await listPeopleRoute();
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(errorSpy).toHaveBeenCalled();
  });
});
