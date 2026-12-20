import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";

const CommentSchema = new Schema(
  {
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
    },
    content: {
      type: String,
      default: "",
      maxlength: 2000,
    },
    isEdited: {
      type: Boolean,
      default: false,
      required: true,
    },
    isHidden: {
      type: Boolean,
      default: false,
      required: true,
    },
    hiddenBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    hiddenByRole: {
      type: String,
      enum: ["AUTHOR", "ADMIN", null],
      default: null,
    },
    hiddenAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      required: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "comments",
    timestamps: true,
    autoIndex: false,
  },
);

CommentSchema.index(
  { postId: 1, parentId: 1, createdAt: 1 },
  { name: "comments_post_parent_created" },
);
CommentSchema.index({ parentId: 1 }, { name: "comments_parent" });
CommentSchema.index(
  { authorId: 1, createdAt: -1 },
  { name: "comments_author_created" },
);

export type CommentDocument = InferSchemaType<typeof CommentSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const CommentModel: Model<CommentDocument> =
  (mongoose.models.Comment as Model<CommentDocument> | undefined) ??
  mongoose.model<CommentDocument>("Comment", CommentSchema);
