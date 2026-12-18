import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createTask, listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const tasks = await listTasks();
    return Response.json({ tasks });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    const task = await createTask(body);
    return Response.json({ task }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
