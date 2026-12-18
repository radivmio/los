import { errorResponse } from "@/lib/http/api";
import { recordSiteVisit } from "@/lib/services/sites-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext): Promise<Response> {
  try {
    const { id } = await context.params;
    const site = await recordSiteVisit(id);
    return Response.json({ site });
  } catch (error) {
    return errorResponse(error);
  }
}
