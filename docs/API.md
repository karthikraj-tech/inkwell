# Inkwell REST API Reference

This document describes the REST API endpoints currently implemented in Inkwell (Phases 1–4).

## Conventions

- **Runtime:** All API Route Handlers run on Node.js (`export const runtime = "nodejs"`).
- **Origin Protection:** Every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`) must include a valid `Origin` header matching `BETTER_AUTH_URL` or `ALLOWED_ORIGINS`. Missing or untrusted origins return `403 FORBIDDEN`.
- **Error Format:** Errors return a consistent JSON shape without stack traces or secrets:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data.",
    "details": {
      "field": ["Reason"]
    }
  }
}
```

- **Safe Author Output:** Public post responses include `author: { id, name }` only — never password hashes or other users' email addresses.

---

## 1. Health & Auth Endpoints

### `GET /api/health`

Checks MongoDB connectivity without exposing connection details.

- **Access:** Public
- **Response `200`:** `{"status":"ok"}`
- **Errors:** `503` `{"status":"error"}`

### Better Auth Endpoints (`/api/auth/[...all]`)

- `POST /api/auth/sign-up/email` — Register with `{ name, email, password }` (password min 8 chars; `role` is ignored and always set to `"USER"`). Rate-limited to 5 requests per 60s per IP (stored in MongoDB `rateLimit` collection; prefers `x-vercel-forwarded-for`, `x-real-ip`, `x-forwarded-for` and rejects spoofed multi-value chains).
- `POST /api/auth/sign-in/email` — Sign in with `{ email, password }`. Sets HTTP-only session cookie. Rate-limited to 5 requests per 60s per IP (stored in MongoDB `rateLimit` collection).
- `POST /api/auth/sign-out` — Clears session cookie.
- `GET /api/auth/get-session` — Returns current session/user or `null`.

### `GET /api/me`

Returns the current signed-in user with their fresh `role` read from MongoDB.

- **Access:** Signed-in User or Admin
- **Response `200`:** `{ "user": { "id", "name", "email", "role" } }`
- **Errors:** `401 UNAUTHORIZED`

### `GET /api/admin/check`

Verifies that the caller holds the `ADMIN` role in MongoDB.

- **Access:** Admin only
- **Response `200`:** `{ "ok": true, "userId", "role": "ADMIN" }`
- **Errors:** `401 UNAUTHORIZED`, `403 FORBIDDEN`

---

## 2. Posts API (`/api/posts`)

### `GET /api/posts`

Returns a paginated public feed of **`PUBLISHED` posts only** (drafts never appear).

- **Access:** Public (Guests, Users, Admins)
- **Query Parameters:**
  - `q` *(optional)*: Search keywords matched against the text index (`title`, `excerpt`, `content`, `tags`).
  - `tag` *(optional)*: Lowercase tag filter (`^[a-z0-9-]+$`).
  - `sort` *(optional, default `"newest"`)*: `"newest"` or `"oldest"`.
  - `page` *(optional, default `1`, min `1`, max `1000`)*.
  - `limit` *(optional, default `10`, min `1`, **max `50`**)*.
- **Response `200`:**

```json
{
  "items": [
    {
      "id": "...",
      "title": "...",
      "slug": "...",
      "excerpt": "...",
      "coverImageUrl": "https://...",
      "tags": ["nextjs", "mongodb"],
      "status": "PUBLISHED",
      "version": 1,
      "author": { "id": "...", "name": "..." },
      "publishedAt": "2026-12-10T00:00:00.000Z",
      "createdAt": "2026-12-10T00:00:00.000Z",
      "updatedAt": "2026-12-10T00:00:00.000Z"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 1,
  "totalPages": 1
}
```

- **Errors:** `400 VALIDATION_ERROR` (e.g., `limit > 50` or unknown query parameter)

---

### `POST /api/posts`

Creates a new post owned by the signed-in user (`authorId` comes strictly from the session). Generates a unique `slug` safely even under simultaneous requests with the same title.

- **Access:** Signed-in User or Admin
- **Headers:** Trusted `Origin`, valid session cookie
- **Request Body:**
  - `title`: string (3–150 chars, required)
  - `content`: string (Markdown, 1–50,000 chars, required)
  - `excerpt`: string (max 300 chars, optional — derived from `content` if omitted)
  - `coverImageUrl`: HTTPS URL string, `""`, or `null` (optional)
  - `tags`: up to 5 lowercase tags (`^[a-z0-9-]+$`, deduplicated, optional)
  - `status`: `"DRAFT"` (default) or `"PUBLISHED"`
- **Response `201`:** `{ "post": { ...PostSummary, "content": "..." } }`
- **Errors:** `400 INVALID_JSON` / `VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN` (bad Origin), `409 CONFLICT`

---

### `GET /api/posts/mine`

Lists the current signed-in user's own posts (both `DRAFT` and `PUBLISHED`).

- **Access:** Signed-in User or Admin (own posts only)
- **Query Parameters:** `status` (`"DRAFT"` or `"PUBLISHED"`, optional), `page` (default `1`), `limit` (default `10`, max `50`)
- **Response `200`:** `{ "items": [...], "page", "limit", "total", "totalPages" }`
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`

---

### `GET /api/posts/by-slug/[slug]`

Returns full details for a single post by `slug`.

- **Access:**
  - `PUBLISHED` posts: Everyone
  - `DRAFT` posts: **Post author only** (guests, other users, and Admins receive `404`)
- **Response `200`:** `{ "post": { ...PostSummary, "content": "..." } }`
- **Errors:** `404 NOT_FOUND`

---

### `GET /api/posts/[id]`

Returns full details for a single post by MongoDB `ObjectId`.

- **Access:**
  - `PUBLISHED` posts: Everyone
  - `DRAFT` posts: **Post author only** (others receive `404`)
- **Response `200`:** `{ "post": { ...PostSummary, "content": "..." } }`
- **Errors:** `400 INVALID_ID`, `404 NOT_FOUND`

---

### `PATCH /api/posts/[id]`

Updates, publishes (`status: "PUBLISHED"`), or unpublishes (`status: "DRAFT"`) a post.

- **Access:** **Post author only** (Admins cannot edit another user's post).
- **Slug stability:** Changing `title` regenerates `slug` only if the post is a never-published draft (`status === "DRAFT"` and `publishedAt === null`). Once published, the slug never changes.
- **Optimistic concurrency:** Every update must send the current `version` integer. MongoDB checks `{ _id, authorId, version }` and increments `version` atomically. A stale `version` returns `409 CONFLICT`.
- **Request Body:** `{ "version": 1, "title"?, "content"?, "excerpt"?, "coverImageUrl"?, "tags"?, "status"? }` (at least one field besides `version`)
- **Response `200`:** `{ "post": { ...PostSummary, "content": "..." } }`
- **Errors:**
  - `400 INVALID_ID` / `INVALID_JSON` / `VALIDATION_ERROR`
  - `401 UNAUTHORIZED`
  - `403 FORBIDDEN` (bad Origin, or editing another user's published post)
  - `404 NOT_FOUND` (missing post, or someone else's draft)
  - `409 CONFLICT` (stale `version`)

---

### `DELETE /api/posts/[id]`

Deletes a post and all its comments inside a MongoDB transaction.

- **Access:** **Post author** or **Admin**
- **Response `200`:** `{ "deleted": true, "id": "..." }`
- **Errors:** `400 INVALID_ID`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`

---

## 3. Comments API

### `GET /api/posts/[id]/comments`

Lists paginated top-level comments (`parentId: null`) for a **`PUBLISHED` post only**, along with a bounded slice of 1-level replies per top-level comment.

- **Access:** Public (published posts only; drafts return `404` for everyone)
- **Query Parameters:**
  - `page` *(optional, default `1`, min `1`, max `1000`)* — page of top-level comments
  - `limit` *(optional, default `20`, min `1`, **max `50`**)* — top-level comments per page
  - `replyLimit` *(optional, default `20`, min `1`, **max `50`**)* — maximum replies returned per top-level comment
- **Privacy / Placeholder Rules:**
  - Deleted comments (kept as placeholders when they have replies): `content: null`, `author: null`, `isDeleted: true`, `isEdited: false`, `placeholder: "[Comment deleted]"`.
  - Hidden comments: for Guests, other Users, and the comment author, `content: null`, `isHidden: true`, `placeholder: "[Comment hidden]"`. Only the **post author** and **Admin** receive hidden `content` for moderation.
- **Response `200`:**

```json
{
  "items": [
    {
      "id": "...",
      "postId": "...",
      "parentId": null,
      "author": { "id": "...", "name": "..." },
      "content": "Great article!",
      "placeholder": null,
      "isEdited": false,
      "isHidden": false,
      "isDeleted": false,
      "createdAt": "2026-12-19T12:00:00.000Z",
      "updatedAt": "2026-12-19T12:00:00.000Z",
      "replies": [],
      "replyCount": 0,
      "hasMoreReplies": false
    }
  ],
  "page": 1,
  "limit": 20,
  "replyLimit": 20,
  "total": 1,
  "totalPages": 1
}
```

- **Errors:** `400 INVALID_ID` / `VALIDATION_ERROR`, `404 NOT_FOUND` (missing or draft post)

---

### `POST /api/posts/[id]/comments`

Creates a top-level comment or a 1-level reply on a **`PUBLISHED` post**.

- **Access:** Signed-in User or Admin
- **Headers:** Trusted `Origin`, valid session cookie
- **Rate Limit:** `10` comments per `60` seconds per authenticated user (`429 RATE_LIMITED` with `Retry-After` header). Stored atomically in MongoDB (`comment_rate_limits` collection with automatic TTL expiration) so limits are shared across serverless instances.
- **Request Body:**
  - `content`: string (trimmed, 1–2,000 chars, required)
  - `parentId`: ObjectId string or `null` (optional). If provided, the parent must exist, belong to the **same post**, be a **top-level** comment (`parentId: null`), and must not be deleted or hidden.
- **Response `201`:** `{ "comment": { ...CommentDTO } }`
- **Errors:**
  - `400 INVALID_ID` / `INVALID_JSON` / `VALIDATION_ERROR` / `INVALID_PARENT` (cross-post reply or >1 level deep)
  - `401 UNAUTHORIZED`
  - `403 FORBIDDEN` (bad Origin)
  - `404 NOT_FOUND` (missing/draft post or missing parent comment)
  - `409 CONFLICT` (parent is deleted or hidden)
  - `429 RATE_LIMITED`

---

### `PATCH /api/comments/[id]`

Edits a comment's text and marks `isEdited: true`.

- **Access:** **Comment author only** (post author and Admin receive `403`).
- **Headers:** Trusted `Origin`, valid session cookie
- **Request Body:** `{ "content": "..." }` (trimmed, 1–2,000 chars)
- **Response `200`:** `{ "comment": { ...CommentDTO, "isEdited": true } }`
- **Errors:**
  - `400 INVALID_ID` / `INVALID_JSON` / `VALIDATION_ERROR`
  - `401 UNAUTHORIZED`
  - `403 FORBIDDEN` (bad Origin or not comment author)
  - `404 NOT_FOUND` (missing comment or post is not published)
  - `409 CONFLICT` (comment is deleted or hidden)

---

### `DELETE /api/comments/[id]`

Deletes a comment inside a MongoDB transaction.

- **Access:** **Comment author only** (post author and Admin receive `403`).
- **Headers:** Trusted `Origin`, valid session cookie
- **Placeholder Rule:**
  - If the comment has replies, its `content` is wiped to `""`, `isDeleted` is set to `true`, and `placeholder: true` is returned so replies stay visible under `"[Comment deleted]"`.
  - If the comment has no replies, it is hard-deleted (`placeholder: false`). If it was the last remaining reply under an already-deleted parent, that orphaned deleted parent is also removed in the same transaction.
- **Response `200`:** `{ "deleted": true, "placeholder": false, "id": "..." }`
- **Errors:** `400 INVALID_ID`, `401 UNAUTHORIZED`, `403 FORBIDDEN`, `404 NOT_FOUND`

---

### `PATCH /api/comments/[id]/visibility`

Hides or unhides a comment on a published post.

- **Access:** **Post author** (of that comment's post) or **Admin** only.
- **Headers:** Trusted `Origin`, valid session cookie
- **Request Body:** `{ "isHidden": true }` or `{ "isHidden": false }`
- **Response `200`:** `{ "comment": { ...CommentDTO } }`
- **Errors:**
  - `400 INVALID_ID` / `INVALID_JSON` / `VALIDATION_ERROR`
  - `401 UNAUTHORIZED`
  - `403 FORBIDDEN` (bad Origin or neither post author nor Admin)
  - `404 NOT_FOUND` (missing comment, or post is missing/not published)
  - `409 CONFLICT` (cannot hide/unhide a deleted comment)
