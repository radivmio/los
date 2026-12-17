import { readFile } from "node:fs/promises";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";

const raw = JSON.parse(await readFile("data/people.json", "utf8"));
const app = initializeApp({
  apiKey: "AIzaSyCTMhK_n19fKkQtcuvBhWw10nOdtjQM1Wo",
  authDomain: "los4-99971.firebaseapp.com",
  projectId: "los4-99971",
  storageBucket: "los4-99971.firebasestorage.app",
  messagingSenderId: "511277360905",
  appId: "1:511277360905:web:303bd368778989913c15d8",
  measurementId: "G-0SF46KD808",
});
const db = getFirestore(app);
for (const person of raw.people ?? []) {
  await setDoc(doc(db, "people", person.id), {
    name: person.name,
    role: person.role,
    createdAt: person.createdAt,
    updatedAt: person.updatedAt,
    evaluation: person.evaluation ?? null,
  });
  console.log("migrated", person.id, person.name, "/", person.role);
}
process.exit(0);
