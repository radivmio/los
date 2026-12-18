import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { getWorkspaceSettings, saveWorkspaceSettings } from "@/lib/services/settings-service";

export const dynamic = "force-dynamic";

export const GET = withApiAuth(async () => {
  try {
    const settings = await getWorkspaceSettings();
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
});

export const PUT = withApiAuth(async (request) => {
  try {
    const body = await readJsonBody(request);
    const settings = await saveWorkspaceSettings(body);
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
});
