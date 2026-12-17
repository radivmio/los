import type { PeopleRepository } from "@/lib/data/people-repository";
import type { Person } from "@/lib/domain/person";

function clonePerson(person: Person): Person {
  return {
    ...person,
    evaluation: person.evaluation
      ? { ...person.evaluation, scores: { ...person.evaluation.scores } }
      : null,
  };
}

/** In-memory PeopleRepository used by service and API route tests. */
export function createInMemoryPeopleRepository(seed: Person[] = []): PeopleRepository {
  const people = new Map<string, Person>(
    seed.map((person) => [person.id, clonePerson(person)]),
  );

  return {
    async list() {
      return Array.from(people.values(), clonePerson);
    },
    async get(id) {
      const person = people.get(id);
      return person ? clonePerson(person) : null;
    },
    async insert(person) {
      people.set(person.id, clonePerson(person));
      return clonePerson(person);
    },
    async update(id, update) {
      const current = people.get(id);
      if (!current) {
        return null;
      }
      const next = update(clonePerson(current));
      people.set(id, clonePerson(next));
      return clonePerson(next);
    },
    async remove(id) {
      return people.delete(id);
    },
  };
}
