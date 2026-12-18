import { errorResponse, readJsonBody } from "@/lib/http/api";
import { removeProjectTask, updateProjectTask } from "@/lib/services/projects-service";

interface RouteContext {
  params: Promise<{ id: string; taskId: string }>;
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id, taskId } = await context.params;
    const body = await readJsonBody(request);
    const project = await updateProjectTask(id, taskId, body);
    return Response.json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id, taskId } = await context.params;
    const project = await removeProjectTask(id, taskId);
    return Response.json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
