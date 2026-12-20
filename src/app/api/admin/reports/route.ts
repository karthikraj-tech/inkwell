import { jsonError, jsonSuccess } from "@/lib/api-response";
import { getAdminModerationData } from "@/lib/moderation";
import { requireAdmin } from "@/lib/security";
import { REPORT_STATUSES, type ReportStatus } from "@/models/report.model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/reports
 * Admin-only endpoint returning counts, reports, and moderation logs.
 */
export async function GET(request: Request): Promise<Response> {
  const authResult = await requireAdmin(request);
  if (!authResult.ok) return authResult.response;

  const url = new URL(request.url);
  const rawStatus = (url.searchParams.get("status") ?? "OPEN").toUpperCase();

  let statusFilter: ReportStatus | "ALL";
  if (rawStatus === "ALL") {
    statusFilter = "ALL";
  } else if ((REPORT_STATUSES as readonly string[]).includes(rawStatus)) {
    statusFilter = rawStatus as ReportStatus;
  } else {
    return jsonError(400, "VALIDATION_ERROR", "Invalid report status filter.");
  }

  const data = await getAdminModerationData(statusFilter);
  return jsonSuccess(data);
}
