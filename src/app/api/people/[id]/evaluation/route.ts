import { errorResponse, readJsonBody } from "@/lib/http/api";
import { clearEvaluation, saveEvaluation } from "@/lib/services/people-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PUT(request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const person = await saveEvaluation(id, body);
    return Response.json({ person });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id } = await context.params;
    const person = await clearEvaluation(id);
    return Response.json({ person });
  } catch (error) {
    return errorResponse(error);
  }
}
