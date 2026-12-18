import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createSite, listSites } from "@/lib/services/sites-service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const sites = await listSites();
    return Response.json({ sites });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    const site = await createSite(body);
    return Response.json({ site }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
