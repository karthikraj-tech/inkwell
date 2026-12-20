import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";

const BookmarkSchema = new Schema(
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
    collection: "bookmarks",
    timestamps: { createdAt: true, updatedAt: false },
    autoIndex: false,
  },
);

BookmarkSchema.index(
  { userId: 1, postId: 1 },
  { unique: true, name: "bookmarks_user_post_unique" },
);
BookmarkSchema.index(
  { userId: 1, createdAt: -1 },
  { name: "bookmarks_user_created_idx" },
);
BookmarkSchema.index({ postId: 1 }, { name: "bookmarks_post_idx" });

export type BookmarkDocument = InferSchemaType<typeof BookmarkSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const BookmarkModel: Model<BookmarkDocument> =
  (mongoose.models.Bookmark as Model<BookmarkDocument> | undefined) ??
  mongoose.model<BookmarkDocument>("Bookmark", BookmarkSchema);
