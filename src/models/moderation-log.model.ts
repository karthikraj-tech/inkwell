import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";

export const MODERATION_ACTIONS = [
  "HIDE_POST",
  "RESTORE_POST",
  "HIDE_COMMENT",
  "RESTORE_COMMENT",
  "DISMISS_REPORT",
] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export const MODERATION_TARGET_TYPES = ["POST", "COMMENT", "REPORT"] as const;

const ModerationLogSchema = new Schema(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    action: {
      type: String,
      enum: MODERATION_ACTIONS,
      required: true,
    },
    targetType: {
      type: String,
      enum: MODERATION_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    reportId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    note: {
      type: String,
      default: "",
      maxlength: 300,
    },
  },
  {
    collection: "moderation_logs",
    timestamps: { createdAt: true, updatedAt: false },
    autoIndex: false,
  },
);

ModerationLogSchema.index(
  { createdAt: -1 },
  { name: "moderation_logs_created_idx" },
);
ModerationLogSchema.index(
  { targetType: 1, targetId: 1, createdAt: -1 },
  { name: "moderation_logs_target_created_idx" },
);

export type ModerationLogDocument = InferSchemaType<typeof ModerationLogSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const ModerationLogModel: Model<ModerationLogDocument> =
  (mongoose.models.ModerationLog as Model<ModerationLogDocument> | undefined) ??
  mongoose.model<ModerationLogDocument>("ModerationLog", ModerationLogSchema);
