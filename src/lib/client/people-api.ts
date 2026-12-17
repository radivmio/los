import type { EvaluationDraft, Person, PersonDraft } from "../domain/person";
import { request } from "./api-client";

export { ApiError } from "./api-client";

function personUrl(id: string): string {
  return `/api/people/${encodeURIComponent(id)}`;
}

export async function createPersonRequest(input: PersonDraft): Promise<Person> {
  const body = await request<{ person: Person }>("/api/people", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return body.person;
}

export async function updatePersonRequest(id: string, input: PersonDraft): Promise<Person> {
  const body = await request<{ person: Person }>(personUrl(id), {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return body.person;
}

export async function deletePersonRequest(id: string): Promise<void> {
  await request<void>(personUrl(id), { method: "DELETE" });
}

export async function saveEvaluationRequest(
  id: string,
  input: EvaluationDraft,
): Promise<Person> {
  const body = await request<{ person: Person }>(`${personUrl(id)}/evaluation`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  return body.person;
}

export async function clearEvaluationRequest(id: string): Promise<Person> {
  const body = await request<{ person: Person }>(`${personUrl(id)}/evaluation`, {
    method: "DELETE",
  });
  return body.person;
}
