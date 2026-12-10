import { jsonSuccess } from "@/lib/api-response";
import { requireUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const authResult = await requireUser(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  return jsonSuccess({ user: authResult.user });
}
