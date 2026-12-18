import { withApiAuth } from "@/lib/auth/guard";
import { errorResponse, readJsonBody } from "@/lib/http/api";
import { createPerson, listPeople } from "@/lib/services/people-service";

export const dynamic = "force-dynamic";

export const GET = withApiAuth(async () => {
  try {
    const people = await listPeople();
    return Response.json({ people });
  } catch (error) {
    return errorResponse(error);
  }
});

export const POST = withApiAuth(async (request) => {
  try {
    const body = await readJsonBody(request);
    const person = await createPerson(body);
    return Response.json({ person }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
});
