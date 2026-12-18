import { serializeClearedSessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  const cookie = serializeClearedSessionCookie(
    process.env.NODE_ENV === "production",
  );
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" },
    },
  );
}
