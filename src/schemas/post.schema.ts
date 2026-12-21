import mongoose from "mongoose";
import { z } from "zod";
import { isSafeImageUrl } from "@/lib/markdown";
import { POST_STATUSES } from "@/models/post.model";

export const MAX_POSTS_PAGE_SIZE = 50;

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

export const objectIdSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      OBJECT_ID_HEX_REGEX.test(value) && mongoose.Types.ObjectId.isValid(value),
    {
      message: "Invalid ObjectId.",
    },
  );

const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Tag cannot be empty.")
  .max(30, "Tag must be 30 characters or fewer.")
  .regex(
    /^[a-z0-9-]+$/,
    "Tags may contain only lowercase letters, numbers, and hyphens.",
  );

const tagsArraySchema = z
  .array(tagSchema)
  .max(5, "You can add at most 5 tags.")
  .transform((tags) => Array.from(new Set(tags)));

const coverImageUrlInputSchema = z.union([
  z
    .string()
    .trim()
    .max(2048)
    .refine((url) => isSafeImageUrl(url), {
      message: "Cover image URL must be a valid HTTPS URL.",
    }),
  z.literal(""),
  z.null(),
]);

const optionalCreateCoverImageUrlSchema = coverImageUrlInputSchema
  .optional()
  .transform((val) => (val === "" || val === undefined ? null : val));

const optionalUpdateCoverImageUrlSchema = coverImageUrlInputSchema
  .optional()
  .transform((val) => (val === "" ? null : val));

const emptyStringToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

export const createPostSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(150, "Title must be 150 characters or fewer."),
  content: z
    .string()
    .trim()
    .min(1, "Content is required.")
    .max(50000, "Content must be 50000 characters or fewer."),
  excerpt: z.string().trim().max(300).optional(),
  coverImageUrl: optionalCreateCoverImageUrlSchema,
  tags: tagsArraySchema.optional().default([]),
  status: z.enum(POST_STATUSES).optional().default("DRAFT"),
});

export const updatePostSchema = z
  .strictObject({
    version: z.number().int().min(1, "Valid version number is required."),
    title: z.string().trim().min(3).max(150).optional(),
    content: z.string().trim().min(1).max(50000).optional(),
    excerpt: z.string().trim().max(300).optional(),
    coverImageUrl: optionalUpdateCoverImageUrlSchema,
    tags: tagsArraySchema.optional(),
    status: z.enum(POST_STATUSES).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.content !== undefined ||
      data.excerpt !== undefined ||
      data.coverImageUrl !== undefined ||
      data.tags !== undefined ||
      data.status !== undefined,
    {
      message: "At least one field to update must be provided.",
    },
  );

export const listPostsQuerySchema = z.strictObject({
  q: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(100).optional(),
  ),
  tag: z.preprocess(emptyStringToUndefined, tagSchema.optional()),
  sort: z.enum(["newest", "oldest"]).optional().default("newest"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_POSTS_PAGE_SIZE)
    .optional()
    .default(10),
});

export const listMyPostsQuerySchema = z.strictObject({
  status: z.preprocess(
    emptyStringToUndefined,
    z.enum(POST_STATUSES).optional(),
  ),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_POSTS_PAGE_SIZE)
    .optional()
    .default(10),
});
