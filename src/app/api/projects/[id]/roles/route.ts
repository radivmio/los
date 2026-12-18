import { errorResponse, readJsonBody } from "@/lib/http/api";
import { addProjectRole } from "@/lib/services/projects-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const project = await addProjectRole(id, body);
    return Response.json({ project }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
