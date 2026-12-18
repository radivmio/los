import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createNote, listNotes } from "@/lib/services/notes-service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const notes = await listNotes();
    return Response.json({ notes });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    const note = await createNote(body);
    return Response.json({ note }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
