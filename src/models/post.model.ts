import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";
import { isSafeImageUrl } from "@/lib/markdown";

export const POST_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

const PostSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 150,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 120,
    },
    content: {
      type: String,
      required: true,
      minlength: 1,
      maxlength: 50000,
    },
    excerpt: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 300,
    },
    coverImageUrl: {
      type: String,
      default: null,
      validate: {
        validator: (value: string | null) =>
          value === null || isSafeImageUrl(value),
        message: "Cover image URL must be a valid HTTPS URL.",
      },
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (tags: string[]) => tags.length <= 5,
        message: "A post can have at most 5 tags.",
      },
    },
    status: {
      type: String,
      enum: POST_STATUSES,
      default: "DRAFT",
      required: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    publishedAt: {
      type: Date,
      default: null,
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
    hiddenAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "posts",
    timestamps: true,
    autoIndex: false,
  },
);

PostSchema.index({ slug: 1 }, { unique: true, name: "posts_slug_unique" });
PostSchema.index(
  { status: 1, isHidden: 1, publishedAt: -1, createdAt: -1 },
  { name: "posts_feed_status_hidden_date" },
);
PostSchema.index(
  { status: 1, isHidden: 1, tags: 1, publishedAt: -1 },
  { name: "posts_tags_status_hidden_date" },
);
PostSchema.index(
  { status: 1, publishedAt: -1, createdAt: -1 },
  { name: "posts_feed_status_date" },
);
PostSchema.index(
  { status: 1, tags: 1, publishedAt: -1 },
  { name: "posts_tags_status_date" },
);
PostSchema.index(
  { authorId: 1, updatedAt: -1 },
  { name: "posts_author_updated" },
);
PostSchema.index(
  { title: "text", excerpt: "text", content: "text", tags: "text" },
  { name: "posts_text_search" },
);

export type PostDocument = InferSchemaType<typeof PostSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const PostModel: Model<PostDocument> =
  (mongoose.models.Post as Model<PostDocument> | undefined) ??
  mongoose.model<PostDocument>("Post", PostSchema);
