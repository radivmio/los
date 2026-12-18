import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createNote, listNotes } from "@/lib/services/notes-service";

export const dynamic = "force-dynamic";

export const GET = withApiAuth(async () => {
  try {
    const notes = await listNotes();
    return Response.json({ notes });
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withApiAuth(async (request) => {
  try {
    const body = await readJsonBody(request);
    const note = await createNote(body);
    return Response.json({ note }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
