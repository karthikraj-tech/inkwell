import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";

const LikeSchema = new Schema(
  {
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
  },
  {
    collection: "likes",
    timestamps: { createdAt: true, updatedAt: false },
    autoIndex: false,
  },
);

LikeSchema.index(
  { postId: 1, userId: 1 },
  { unique: true, name: "likes_post_user_unique" },
);
LikeSchema.index({ postId: 1 }, { name: "likes_post_idx" });

export type LikeDocument = InferSchemaType<typeof LikeSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const LikeModel: Model<LikeDocument> =
  (mongoose.models.Like as Model<LikeDocument> | undefined) ??
  mongoose.model<LikeDocument>("Like", LikeSchema);
