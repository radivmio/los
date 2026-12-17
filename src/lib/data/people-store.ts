import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Person } from "../domain/person";

/**
 * JSON-file repository for people. One file, atomic writes (temp file +
 * rename), and an in-process lock per file so overlapping requests do not
 * clobber each other's read-modify-write cycles.
 */

interface PeopleFile {
  version: 1;
  people: Person[];
}

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreError";
  }
}

export function resolveDataDir(): string {
  const override = process.env.LIFEOS_DATA_DIR?.trim();
  return override ? path.resolve(override) : path.join(process.cwd(), "data");
}

export function peopleFilePath(): string {
  return path.join(resolveDataDir(), "people.json");
}

const fileLocks = new Map<string, Promise<void>>();

async function withFileLock<T>(filePath: string, task: () => Promise<T>): Promise<T> {
  const previous = fileLocks.get(filePath) ?? Promise.resolve();
  const run = previous.then(task, task);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  fileLocks.set(filePath, settled);
  try {
    return await run;
  } finally {
    if (fileLocks.get(filePath) === settled) {
      fileLocks.delete(filePath);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPersonRecord(value: unknown): value is Person {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.role === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    (value.evaluation === null || isRecord(value.evaluation))
  );
}

async function readPeopleFile(filePath: string): Promise<PeopleFile> {
  let raw: string;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { version: 1, people: [] };
    }
    throw error;
  }

  if (raw.trim().length === 0) {
    return { version: 1, people: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StoreError(`Data file is not valid JSON: ${filePath}`);
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.people) || !parsed.people.every(isPersonRecord)) {
    throw new StoreError(`Data file has an unexpected shape: ${filePath}`);
  }

  return { version: 1, people: parsed.people };
}

async function writePeopleFile(filePath: string, data: PeopleFile): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await fs.rename(tempPath, filePath);
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function listPeople(): Promise<Person[]> {
  const filePath = peopleFilePath();
  return withFileLock(filePath, async () => {
    const data = await readPeopleFile(filePath);
    return data.people;
  });
}

export async function getPersonById(id: string): Promise<Person | null> {
  const people = await listPeople();
  return people.find((person) => person.id === id) ?? null;
}

export async function insertPerson(person: Person): Promise<Person> {
  const filePath = peopleFilePath();
  return withFileLock(filePath, async () => {
    const data = await readPeopleFile(filePath);
    await writePeopleFile(filePath, { version: 1, people: [...data.people, person] });
    return person;
  });
}

export async function updatePersonRecord(
  id: string,
  update: (person: Person) => Person,
): Promise<Person | null> {
  const filePath = peopleFilePath();
  return withFileLock(filePath, async () => {
    const data = await readPeopleFile(filePath);
    const index = data.people.findIndex((person) => person.id === id);
    if (index === -1) {
      return null;
    }
    const next = update(data.people[index]);
    const people = [...data.people];
    people[index] = next;
    await writePeopleFile(filePath, { version: 1, people });
    return next;
  });
}

export async function removePerson(id: string): Promise<boolean> {
  const filePath = peopleFilePath();
  return withFileLock(filePath, async () => {
    const data = await readPeopleFile(filePath);
    const people = data.people.filter((person) => person.id !== id);
    if (people.length === data.people.length) {
      return false;
    }
    await writePeopleFile(filePath, { version: 1, people });
    return true;
  });
}
