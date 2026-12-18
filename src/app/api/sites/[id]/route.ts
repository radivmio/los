import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { deleteSite, getSite, updateSite } from "@/lib/services/sites-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    const site = await getSite(id);
    return Response.json({ site });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PATCH = withApiAuth<RouteContext>(async (request, context) => {
  try {
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const site = await updateSite(id, body);
    return Response.json({ site });
  } catch (error) {
    return errorResponse(error);
  }
});

export const DELETE = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    await deleteSite(id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
});
