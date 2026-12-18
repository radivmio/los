import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createPerson, listPeople } from "@/lib/services/people-service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const people = await listPeople();
    return Response.json({ people });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJsonBody(request);
    const person = await createPerson(body);
    return Response.json({ person }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
