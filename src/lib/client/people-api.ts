import type { EvaluationDraft, Person, PersonDraft } from "../domain/person";

interface ErrorEnvelope {
  error?: {
    code?: unknown;
    message?: unknown;
    fields?: unknown;
  };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function readErrorEnvelope(body: unknown, status: number): ApiError {
  if (typeof body === "object" && body !== null && "error" in body) {
    const error = (body as ErrorEnvelope).error;
    if (error && typeof error === "object") {
      const code = typeof error.code === "string" ? error.code : "UNKNOWN";
      const message =
        typeof error.message === "string" && error.message.length > 0
          ? error.message
          : `Request failed with status ${status}.`;
      const fields: Record<string, string> = {};
      if (error.fields && typeof error.fields === "object" && !Array.isArray(error.fields)) {
        for (const [key, value] of Object.entries(error.fields as Record<string, unknown>)) {
          if (typeof value === "string") {
            fields[key] = value;
          }
        }
      }
      return new ApiError(status, code, message, fields);
    }
  }
  return new ApiError(status, "UNKNOWN", `Request failed with status ${status}.`);
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the server. Check your connection and try again.",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw readErrorEnvelope(body, response.status);
  }
  return body as T;
}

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
