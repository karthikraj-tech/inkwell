import { z } from "zod";
import { REPORT_REASONS, REPORT_TARGET_TYPES } from "@/models/report.model";
import { objectIdSchema } from "@/schemas/post.schema";

export const createReportSchema = z.strictObject({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: objectIdSchema,
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(500).optional().default(""),
});

export const adminResolveReportSchema = z.strictObject({
  action: z.enum(["HIDE_CONTENT", "RESTORE_CONTENT", "DISMISS"]),
  note: z.string().trim().max(300).optional().default(""),
});

export const adminPostVisibilitySchema = z.strictObject({
  isHidden: z.boolean(),
  note: z.string().trim().max(300).optional().default(""),
});

export const paginationQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});
