import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { deleteNote, getNote, updateNote } from "@/lib/services/notes-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    const note = await getNote(id);
    return Response.json({ note });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PATCH = withApiAuth<RouteContext>(async (request, context) => {
  try {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const note = await updateNote(id, body);
    return Response.json({ note });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    await deleteNote(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
});
