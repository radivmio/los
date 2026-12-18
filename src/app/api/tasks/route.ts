import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createTask, listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const GET = withApiAuth(async () => {
  try {
    const tasks = await listTasks();
    return Response.json({ tasks });
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withApiAuth(async (request) => {
  try {
    const body = await readJsonBody(request);
    const task = await createTask(body);
    return Response.json({ task }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
