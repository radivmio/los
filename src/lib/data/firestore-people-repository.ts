import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  type Firestore,
} from "../firebase/firestore";
import type { Evaluation, Person } from "../domain/person";
import { METRIC_IDS, isMetricId, isValidScore } from "../domain/rubric";
import { StoreError, type PeopleRepository } from "./people-repository";

export const PEOPLE_COLLECTION = "people";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseEvaluation(value: unknown): Evaluation | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (
    !isRecord(value) ||
    !isRecord(value.scores) ||
    typeof value.bestSkill !== "string" ||
    typeof value.notes !== "string" ||
    typeof value.updatedAt !== "string"
  ) {
    return null;
  }

  const rawScores = value.scores;
  const keys = Object.keys(rawScores);
  if (keys.length !== METRIC_IDS.length) {
    return null;
  }
  for (const key of keys) {
    if (!isMetricId(key) || !isValidScore(rawScores[key])) {
      return null;
    }
  }

  return {
    scores: { ...(rawScores as Evaluation["scores"]) },
    bestSkill: value.bestSkill,
    notes: value.notes,
    updatedAt: value.updatedAt,
  };
}

/**
 * Converts a Firestore document into a Person. The document id is the
 * authoritative person id. Throws StoreError when the document does not match
 * the Person shape, so malformed data fails loudly instead of rendering NaN.
 */
export function parsePersonDocument(id: string, data: unknown): Person {
  if (typeof id !== "string" || id.trim().length === 0 || !isRecord(data)) {
    throw new StoreError("Unexpected person document: expected an object with an id.");
  }
  const { name, role, createdAt, updatedAt } = data;
  if (
    typeof name !== "string" ||
    typeof role !== "string" ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    throw new StoreError(
      `Unexpected document shape for ${PEOPLE_COLLECTION}/${id}: name, role, createdAt, and updatedAt must be strings.`,
    );
  }

  const evaluation = parseEvaluation(data.evaluation);
  if (data.evaluation !== null && data.evaluation !== undefined && evaluation === null) {
    throw new StoreError(
      `Unexpected document shape for ${PEOPLE_COLLECTION}/${id}: evaluation is malformed.`,
    );
  }

  return { id, name, role, createdAt, updatedAt, evaluation };
}

function documentPath(id: string): string {
  return `${PEOPLE_COLLECTION}/${id}`;
}

export function createFirestorePeopleRepository(db: Firestore): PeopleRepository {
  const people = () => collection(db, PEOPLE_COLLECTION);
  const personRef = (id: string) => doc(db, PEOPLE_COLLECTION, id);

  return {
    async list() {
      const snapshot = await getDocs(people());
      return snapshot.docs.map((entry) => parsePersonDocument(entry.id, entry.data()));
    },

    async get(id) {
      const snapshot = await getDoc(personRef(id));
      return snapshot.exists() ? parsePersonDocument(snapshot.id, snapshot.data()) : null;
    },

    async insert(person) {
      await setDoc(personRef(person.id), {
        name: person.name,
        role: person.role,
        createdAt: person.createdAt,
        updatedAt: person.updatedAt,
        evaluation: person.evaluation,
      });
      return person;
    },

    async update(id, update) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = personRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return null;
          }
          const current = parsePersonDocument(snapshot.id, snapshot.data());
          const next = update(current);
          transaction.set(reference, {
            name: next.name,
            role: next.role,
            createdAt: next.createdAt,
            updatedAt: next.updatedAt,
            evaluation: next.evaluation,
          });
          return next;
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not update ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },

    async remove(id) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = personRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return false;
          }
          transaction.delete(reference);
          return true;
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not remove ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },
  };
}
