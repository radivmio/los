export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

function envOrDefault(value: string | undefined, fallback: string): string {
  return value !== undefined && value.trim().length > 0 ? value.trim() : fallback;
}

/**
 * Firebase web app configuration for the LifeOS project. These identifiers are
 * public client configuration (not credentials); data access is governed by
 * Firestore rules. Each value can be overridden at build time with a matching
 * NEXT_PUBLIC_FIREBASE_* environment variable.
 */
export const firebaseConfig: FirebaseClientConfig = {
  apiKey: envOrDefault(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    "AIzaSyCTMhK_n19fKkQtcuvBhWw10nOdtjQM1Wo",
  ),
  authDomain: envOrDefault(
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    "los4-99971.firebaseapp.com",
  ),
  projectId: envOrDefault(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, "los4-99971"),
  storageBucket: envOrDefault(
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    "los4-99971.firebasestorage.app",
  ),
  messagingSenderId: envOrDefault(
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    "511277360905",
  ),
  appId: envOrDefault(
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    "1:511277360905:web:303bd368778989913c15d8",
  ),
  measurementId: envOrDefault(
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
    "G-0SF46KD808",
  ),
};
