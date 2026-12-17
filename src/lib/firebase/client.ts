import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./config";

/** Returns the singleton Firebase app, initializing it on first use. */
export function getFirebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

/** Returns the Firestore database for the LifeOS Firebase project. */
export function getDb(): Firestore {
  return getFirestore(getFirebaseApp());
}
