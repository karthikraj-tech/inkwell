import { z } from "zod";
import { objectIdSchema } from "@/schemas/post.schema";

export const MAX_COMMENT_LENGTH = 2000;
export const MAX_COMMENTS_PAGE_SIZE = 50;
export const MAX_REPLIES_PER_COMMENT = 50;

export const createCommentSchema = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(
      MAX_COMMENT_LENGTH,
      `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`,
    ),
  parentId: objectIdSchema.nullable().optional().default(null),
});

export const updateCommentSchema = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(
      MAX_COMMENT_LENGTH,
      `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`,
    ),
});

export const updateCommentVisibilitySchema = z.strictObject({
  isHidden: z.boolean(),
});

export const listCommentsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_COMMENTS_PAGE_SIZE)
    .optional()
    .default(20),
  replyLimit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_REPLIES_PER_COMMENT)
    .optional()
    .default(20),
});
