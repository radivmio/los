import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createProject, listProjects } from "@/lib/services/projects-service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const projects = await listProjects();
    return Response.json({ projects });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    const project = await createProject(body);
    return Response.json({ project }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
