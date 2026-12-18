import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createSite, listSites } from "@/lib/services/sites-service";

export const dynamic = "force-dynamic";

export const GET = withApiAuth(async () => {
  try {
    const sites = await listSites();
    return Response.json({ sites });
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withApiAuth(async (request) => {
  try {
    const body = await readJsonBody(request);
    const site = await createSite(body);
    return Response.json({ site }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
