import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { deletePerson, getPerson, updatePerson } from "@/lib/services/people-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    const person = await getPerson(id);
    return Response.json({ person });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PATCH = withApiAuth<RouteContext>(async (request, context) => {
  try {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const person = await updatePerson(id, body);
    return Response.json({ person });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    await deletePerson(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
});
