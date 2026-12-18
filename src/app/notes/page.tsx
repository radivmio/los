import type { Metadata } from "next";
import { NotesClient } from "@/components/NotesClient";
import { listNotes } from "@/lib/services/notes-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sticky notes",
};

export default async function NotesPage() {
  const notes = await listNotes();
  return <NotesClient initialNotes={notes} />;
}
