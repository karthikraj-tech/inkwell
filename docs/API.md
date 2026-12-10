# Inkwell REST API Reference

This document describes the REST API endpoints currently implemented in Inkwell (Phases 1–3).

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

- `POST /api/auth/sign-up/email` — Register with `{ name, email, password }` (password min 8 chars; `role` is ignored and always set to `"USER"`). Rate-limited to 5 requests per 60s per IP.
- `POST /api/auth/sign-in/email` — Sign in with `{ email, password }`. Sets HTTP-only session cookie. Rate-limited to 5 requests per 60s per IP.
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
