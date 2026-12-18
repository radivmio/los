import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export interface FirebaseAdminCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function nonEmpty(value: string | undefined): string | null {
  return value !== undefined && value.trim().length > 0 ? value.trim() : null;
}

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n");
}

function parseServiceAccountJson(raw: string): FirebaseAdminCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain a JSON object.");
  }
  const record = parsed as Record<string, unknown>;
  const projectId =
    typeof record.project_id === "string" ? nonEmpty(record.project_id) : null;
  const clientEmail =
    typeof record.client_email === "string" ? nonEmpty(record.client_email) : null;
  const privateKey =
    typeof record.private_key === "string"
      ? normalizePrivateKey(record.private_key.trim())
      : null;
  if (projectId === null || clientEmail === null || privateKey === null) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.",
    );
  }
  return { projectId, clientEmail, privateKey };
}

/**
 * Reads Firebase Admin credentials from the environment. Accepts either a full
 * service account JSON payload (FIREBASE_SERVICE_ACCOUNT_JSON) or the three
 * separate FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY
 * values. Returns null when no complete credential set is present so the
 * caller can fail closed.
 */
export function readFirebaseAdminCredentials(
  env: Record<string, string | undefined> = process.env,
): FirebaseAdminCredentials | null {
  const rawJson = nonEmpty(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (rawJson !== null) {
    return parseServiceAccountJson(rawJson);
  }

  const projectId = nonEmpty(env.FIREBASE_PROJECT_ID);
  const clientEmail = nonEmpty(env.FIREBASE_CLIENT_EMAIL);
  const rawPrivateKey = nonEmpty(env.FIREBASE_PRIVATE_KEY);
  if (projectId === null || clientEmail === null || rawPrivateKey === null) {
    return null;
  }
  return {
    projectId,
    clientEmail,
    privateKey: normalizePrivateKey(rawPrivateKey),
  };
}

export function hasFirebaseAdminCredentials(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return readFirebaseAdminCredentials(env) !== null;
}

let cachedApp: App | null = null;

/** Returns the singleton Firebase Admin app, failing closed without credentials. */
export function getFirebaseAdminApp(): App {
  if (cachedApp !== null) {
    return cachedApp;
  }
  const existing = getApps();
  if (existing.length > 0) {
    cachedApp = existing[0];
    return cachedApp;
  }
  const credentials = readFirebaseAdminCredentials();
  if (credentials === null) {
    throw new Error(
      "Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.",
    );
  }
  cachedApp = initializeApp({
    credential: cert({
      projectId: credentials.projectId,
      clientEmail: credentials.clientEmail,
      privateKey: credentials.privateKey,
    }),
    projectId: credentials.projectId,
  });
  return cachedApp;
}

/** Returns the Admin SDK Firestore database for the LifeOS project. */
export function getAdminDb(): Firestore {
  return getFirestore(getFirebaseAdminApp());
}
