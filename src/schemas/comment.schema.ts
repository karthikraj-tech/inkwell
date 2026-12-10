import { z } from "zod";
import { objectIdSchema } from "@/schemas/post.schema";

export const createCommentSchema = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(2000, "Comment must be 2000 characters or fewer."),
  parentId: objectIdSchema.nullable().optional().default(null),
});

export const updateCommentSchema = z.strictObject({
  content: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty.")
    .max(2000, "Comment must be 2000 characters or fewer."),
});

export const updateCommentVisibilitySchema = z.strictObject({
  isHidden: z.boolean(),
});
