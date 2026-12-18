import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { deleteTask, getTask, updateTask } from "@/lib/services/tasks-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    const task = await getTask(id);
    return Response.json({ task });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PATCH = withApiAuth<RouteContext>(async (request, context) => {
  try {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const task = await updateTask(id, body);
    return Response.json({ task });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    await deleteTask(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
});
