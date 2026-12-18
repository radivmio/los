import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse } from "@/lib/http/api";
import { recordSiteVisit } from "@/lib/services/sites-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withApiAuth<RouteContext>(async (_request, context) => {
  try {
    const { id } = await context.params;
    const site = await recordSiteVisit(id);
    return Response.json({ site });
  } catch (error) {
    return errorResponse(error);
  }
});
