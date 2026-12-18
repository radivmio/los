import type { UpdateCheckResult } from "../domain/version";
import { ApiError } from "./api-client";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isUpdateCheckResult(value: unknown): value is UpdateCheckResult {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.currentVersion !== "string" || typeof value.checkedAt !== "string") {
    return false;
  }
  switch (value.status) {
    case "update-available":
      return (
        typeof value.latestVersion === "string" &&
        typeof value.releaseUrl === "string" &&
        typeof value.notes === "string" &&
        isNullableString(value.publishedAt)
      );
    case "up-to-date":
      return (
        typeof value.latestVersion === "string" &&
        typeof value.releaseUrl === "string" &&
        isNullableString(value.publishedAt)
      );
    case "no-release":
      return true;
    case "error":
      return typeof value.message === "string";
    default:
      return false;
  }
}

function readErrorMessage(body: unknown, status: number): string {
  if (isRecord(body) && isRecord(body.error) && typeof body.error.message === "string") {
    return body.error.message;
  }
  return `The update check failed with status ${status}.`;
}

/** Asks the local Next server whether a newer GitHub release exists. */
export async function checkUpdatesRequest(): Promise<UpdateCheckResult> {
  let response: Response;
  try {
    response = await fetch("/api/updates", {
      cache: "no-store",
      headers: { accept: "application/json" },
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the local server. Is the app still running?",
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new ApiError(response.status, "UPDATE_CHECK_FAILED", readErrorMessage(body, response.status));
  }
  if (!isUpdateCheckResult(body)) {
    throw new ApiError(
      response.status,
      "BAD_RESPONSE",
      "The update service returned an unexpected response.",
    );
  }
  return body;
}
