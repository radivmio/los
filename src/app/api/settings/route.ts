import { errorResponse, readJsonBody } from "@/lib/http/api";
import { getWorkspaceSettings, saveWorkspaceSettings } from "@/lib/services/settings-service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const settings = await getWorkspaceSettings();
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    const settings = await saveWorkspaceSettings(body);
    return Response.json({ settings });
  } catch (error) {
    return errorResponse(error);
  }
}
