import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";
import {
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
} from "@/lib/report-constants";

export {
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  type ReportReason,
  type ReportStatus,
  type ReportTargetType,
} from "@/lib/report-constants";

const ReportSchema = new Schema(
  {
    targetType: {
      type: String,
      enum: REPORT_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: true,
    },
    details: {
      type: String,
      default: "",
      maxlength: 500,
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: "OPEN",
      required: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "reports",
    timestamps: true,
    autoIndex: false,
  },
);

ReportSchema.index(
  { reporterId: 1, targetType: 1, targetId: 1 },
  { unique: true, name: "reports_reporter_target_unique" },
);
ReportSchema.index(
  { status: 1, createdAt: -1 },
  { name: "reports_status_created_idx" },
);
ReportSchema.index({ postId: 1 }, { name: "reports_post_idx" });
ReportSchema.index(
  { targetType: 1, targetId: 1 },
  { name: "reports_target_idx" },
);

export type ReportDocument = InferSchemaType<typeof ReportSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const ReportModel: Model<ReportDocument> =
  (mongoose.models.Report as Model<ReportDocument> | undefined) ??
  mongoose.model<ReportDocument>("Report", ReportSchema);
