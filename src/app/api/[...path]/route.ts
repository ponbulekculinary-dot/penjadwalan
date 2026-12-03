import { auth } from "@/auth";
import { dispatch } from "@/server/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  const session = await auth();
  if (!session?.user?.id)
    return Response.json({ error: "Silakan login." }, { status: 401 });
  if (request.method === "POST") {
    const origin = request.headers.get("origin");
    if (
      !origin ||
      origin !== new URL(process.env.AUTH_URL || request.url).origin
    )
      return Response.json({ error: "Origin tidak valid." }, { status: 403 });
  }
  return dispatch(request, session.user.id, (session as unknown as { passwordVersion: number }).passwordVersion);
}
export { handle as GET, handle as POST };
