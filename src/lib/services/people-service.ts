import { randomUUID } from "node:crypto";
import { getPeopleRepository } from "../data/people-store";
import type { PeopleRepository } from "../data/people-repository";
import { NotFoundError } from "../domain/errors";
import {
  createEvaluation,
  parseEvaluationDraft,
  parsePersonDraft,
  type Person,
} from "../domain/person";

export async function listPeople(
  repository: PeopleRepository = getPeopleRepository(),
): Promise<Person[]> {
  const people = await repository.list();
  return [...people].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

export async function findPerson(
  id: string,
  repository: PeopleRepository = getPeopleRepository(),
): Promise<Person | null> {
  return repository.get(id);
}

export async function getPerson(
  id: string,
  repository: PeopleRepository = getPeopleRepository(),
): Promise<Person> {
  const person = await repository.get(id);
  if (!person) {
    throw new NotFoundError("Person not found.");
  }
  return person;
}

export async function createPerson(
  input: unknown,
  now: Date = new Date(),
  repository: PeopleRepository = getPeopleRepository(),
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
  return repository.insert(person);
}

export async function updatePerson(
  id: string,
  input: unknown,
  now: Date = new Date(),
  repository: PeopleRepository = getPeopleRepository(),
): Promise<Person> {
  const draft = parsePersonDraft(input);
  const updated = await repository.update(id, (person) => ({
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

export async function deletePerson(
  id: string,
  repository: PeopleRepository = getPeopleRepository(),
): Promise<void> {
  const removed = await repository.remove(id);
  if (!removed) {
    throw new NotFoundError("Person not found.");
  }
}

export async function saveEvaluation(
  id: string,
  input: unknown,
  now: Date = new Date(),
  repository: PeopleRepository = getPeopleRepository(),
): Promise<Person> {
  const draft = parseEvaluationDraft(input);
  const updated = await repository.update(id, (person) => ({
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
  repository: PeopleRepository = getPeopleRepository(),
): Promise<Person> {
  const updated = await repository.update(id, (person) => ({
    ...person,
    evaluation: null,
    updatedAt: now.toISOString(),
  }));
  if (!updated) {
    throw new NotFoundError("Person not found.");
  }
  return updated;
}
