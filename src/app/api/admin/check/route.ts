import { jsonSuccess } from "@/lib/api-response";
import { requireAdmin } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const authResult = await requireAdmin(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  return jsonSuccess({
    ok: true,
    userId: authResult.user.id,
    role: authResult.user.role,
  });
}
