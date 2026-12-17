import { randomUUID } from "node:crypto";
import * as store from "../data/people-store";
import { NotFoundError } from "../domain/errors";
import {
  createEvaluation,
  parseEvaluationDraft,
  parsePersonDraft,
  type Person,
} from "../domain/person";

export async function listPeople(): Promise<Person[]> {
  const people = await store.listPeople();
  return [...people].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

export async function findPerson(id: string): Promise<Person | null> {
  return store.getPersonById(id);
}

export async function getPerson(id: string): Promise<Person> {
  const person = await store.getPersonById(id);
  if (!person) {
    throw new NotFoundError("Person not found.");
  }
  return person;
}

export async function createPerson(
  input: unknown,
  now: Date = new Date(),
): Promise<Person> {
  const draft = parsePersonDraft(input);
  const timestamp = now.toISOString();
  const person: Person = {
    id: randomUUID(),
    name: draft.name,
    role: draft.role,
    createdAt: timestamp,
    updatedAt: timestamp,
    evaluation: null,
  };
  return store.insertPerson(person);
}

export async function updatePerson(
  id: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Person> {
  const draft = parsePersonDraft(input);
  const updated = await store.updatePersonRecord(id, (person) => ({
    ...person,
    name: draft.name,
    role: draft.role,
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Person not found.");
  }
  return updated;
}

export async function deletePerson(id: string): Promise<void> {
  const removed = await store.removePerson(id);
  if (!removed) {
    throw new NotFoundError("Person not found.");
  }
}

export async function saveEvaluation(
  id: string,
  input: unknown,
  now: Date = new Date(),
): Promise<Person> {
  const draft = parseEvaluationDraft(input);
  const updated = await store.updatePersonRecord(id, (person) => ({
    ...person,
    evaluation: createEvaluation(draft, now),
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Person not found.");
  }
  return updated;
}

export async function clearEvaluation(
  id: string,
  now: Date = new Date(),
): Promise<Person> {
  const updated = await store.updatePersonRecord(id, (person) => ({
    ...person,
    evaluation: null,
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Person not found.");
  }
  return updated;
}
