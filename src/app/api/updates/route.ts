import { errorResponse } from "@/lib/http/api";
import { checkForUpdates } from "@/lib/services/update-service";

export const dynamic = "force-dynamic";

/** Reports whether the running app matches the latest GitHub release. */
export async function GET(): Promise<Response> {
  try {
    const result = await checkForUpdates();
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
