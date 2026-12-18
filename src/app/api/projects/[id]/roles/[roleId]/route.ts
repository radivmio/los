import { errorResponse, readJsonBody } from "@/lib/http/api";
import { removeProjectRole, updateProjectRole } from "@/lib/services/projects-service";

interface RouteContext {
  params: Promise<{ id: string; roleId: string }>;
}

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id, roleId } = await context.params;
    const body = await readJsonBody(request);
    const project = await updateProjectRole(id, roleId, body);
    return Response.json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id, roleId } = await context.params;
    const project = await removeProjectRole(id, roleId);
    return Response.json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
