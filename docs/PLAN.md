# Inkwell — Architecture & 8-Phase Implementation Plan

> [!NOTE]
> This is the approved planning document for Inkwell. Everything follows the rules in [AGENTS.md](../AGENTS.md) and the installed versions in [package.json](../package.json) (`next` 16.5.1, `react` 19.3.1, TypeScript 5, Tailwind CSS 4).

---

## 1. Folder Structure

```text
inkwell/
├── .env.example                     # Safe placeholders only (never real secrets)
├── .github/
│   └── workflows/
│       └── ci.yml                   # Phase 7: lint, typecheck, test, build
├── AGENTS.md                        # Project rules (already in repo)
├── docs/
│   ├── PLAN.md                      # Approved architecture and phase plan
│   └── PROGRESS.md                  # Updated after every phase
├── next.config.ts                   # Next.js config (Phase 8 tweaks if needed)
├── package.json
├── tsconfig.json
├── vitest.config.ts                 # Phase 1: Vitest config for Node + Mongo tests
├── scripts/
│   ├── create-indexes.ts            # Idempotent MongoDB index creation
│   └── make-admin.ts                # CLI-only script to promote first/existing user to ADMIN
├── src/
│   ├── proxy.ts                     # Next.js 16 proxy (UX redirects only, NOT security)
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx               # Root layout, Navbar, Footer, ThemeProvider (6C)
│   │   ├── error.tsx                # Global error boundary UI
│   │   ├── not-found.tsx            # 404 page
│   │   ├── page.tsx                 # Home feed (Server Component)
│   │   ├── register/page.tsx        # Register page
│   │   ├── login/page.tsx           # Login page
│   │   ├── dashboard/page.tsx       # My Posts dashboard (protected)
│   │   ├── posts/
│   │   │   ├── new/page.tsx         # Create post editor (protected)
│   │   │   └── [slug]/
│   │   │       ├── page.tsx         # Public post reader + comments
│   │   │       └── edit/page.tsx    # Edit post editor (author only)
│   │   ├── bookmarks/page.tsx       # Phase 6A: Saved posts (protected)
│   │   ├── authors/[id]/page.tsx    # Phase 6B: Public author profile
│   │   ├── admin/page.tsx           # Phase 6B: Admin moderation dashboard (ADMIN only)
│   │   ├── sitemap.ts               # Phase 6C: Dynamic XML sitemap
│   │   ├── robots.ts                # Phase 6C: Robots rules
│   │   ├── feed.xml/route.ts        # Phase 6C: RSS feed of published posts
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── auth/[...all]/route.ts
│   │       ├── posts/
│   │       │   ├── route.ts         # GET public feed, POST create post
│   │       │   ├── mine/route.ts    # GET current user's posts
│   │       │   ├── by-slug/
│   │       │   │   └── [slug]/route.ts  # GET single post by slug
│   │       │   └── [id]/
│   │       │       ├── route.ts             # PATCH/DELETE post by id
│   │       │       ├── comments/route.ts    # GET/POST comments for a post
│   │       │       ├── like/route.ts        # Phase 6A
│   │       │       └── bookmark/route.ts    # Phase 6A
│   │       ├── comments/
│   │       │   └── [id]/
│   │       │       ├── route.ts             # PATCH edit, DELETE comment
│   │       │       └── visibility/route.ts  # PATCH hide/unhide comment
│   │       ├── bookmarks/route.ts           # Phase 6A
│   │       ├── users/[id]/route.ts          # Phase 6B
│   │       ├── reports/route.ts             # Phase 6B
│   │       └── admin/reports/
│   │           ├── route.ts                 # Phase 6B
│   │           └── [id]/route.ts            # Phase 6B
│   ├── lib/
│   │   ├── env.ts                   # Zod-validated environment variables
│   │   ├── db.ts                    # Single cached MongoClient + Mongoose connection
│   │   ├── auth.ts                  # Better Auth server instance (shared MongoDB adapter)
│   │   ├── auth-client.ts           # Better Auth React client helper
│   │   ├── security.ts              # Origin check, requireAuth/requireAdmin, ObjectId check
│   │   ├── slug.ts                  # URL-safe unique slug generator
│   │   ├── markdown.ts              # Safe URL checks for links & HTTPS cover/inline images
│   │   ├── api-response.ts          # Consistent JSON error/success helpers (no stack traces)
│   │   └── rate-limit.ts            # Phase 7: Request rate limiter for auth/write routes
│   ├── models/
│   │   ├── post.model.ts            # Mongoose Post schema & model
│   │   ├── comment.model.ts         # Mongoose Comment schema & model
│   │   ├── like.model.ts            # Phase 6A
│   │   ├── bookmark.model.ts        # Phase 6A
│   │   └── report.model.ts          # Phase 6B
│   ├── schemas/
│   │   ├── post.schema.ts           # Strict Zod schemas for post create/update/query
│   │   ├── comment.schema.ts        # Strict Zod schemas for comment create/edit/visibility
│   │   └── extra.schema.ts          # Phase 6 Zod schemas (reports, profile)
│   └── components/
│       ├── Navbar.tsx               # Responsive header (360px+) + auth links
│       ├── Footer.tsx
│       ├── PostCard.tsx
│       ├── SearchFilterBar.tsx      # Search, tag filter, sort controls
│       ├── Pagination.tsx
│       ├── MarkdownRenderer.tsx     # Safe react-markdown renderer (no raw HTML)
│       ├── MarkdownEditor.tsx       # Write + live preview tabs/split pane
│       ├── CommentSection.tsx       # Loads/updates comments and replies
│       ├── CommentItem.tsx          # Single comment/reply + edit/delete/hide controls
│       ├── CommentForm.tsx
│       ├── AuthForm.tsx             # Shared login/register form
│       ├── DeletePostButton.tsx
│       ├── EmptyState.tsx
│       ├── ErrorBanner.tsx
│       ├── LoadingSkeleton.tsx
│       ├── LikeButton.tsx           # Phase 6A
│       ├── BookmarkButton.tsx       # Phase 6A
│       ├── ReportModal.tsx          # Phase 6B
│       ├── AdminModerationTable.tsx # Phase 6B
│       └── ThemeToggle.tsx          # Phase 6C
└── tests/
    ├── helpers/
    │   └── test-db.ts               # In-memory MongoDB replica set or *_test DB guard
    ├── unit/
    └── integration/
```

> [!TIP]
> Notice `/api/posts/[id]/route.ts` vs `/api/posts/by-slug/[slug]/route.ts`: in Next.js App Router, two sibling dynamic folders like `[id]` and `[slug]` under `/api/posts/` are **not allowed** (Next.js throws a build error if two dynamic segments share the same parent folder). Using `GET /api/posts/by-slug/[slug]` for reading by slug and `[id]` for `PATCH`/`DELETE` (and `comments`) avoids that conflict cleanly.

---

## 2. MongoDB Collections, Modeling, Indexes & Transactions

### How MongoDB differs from SQL (Quick Guide)

In SQL (like PostgreSQL or MySQL), you have tables with foreign keys that automatically block bad IDs or cascade deletes. MongoDB stores JSON-like **documents** inside **collections** and does **not** enforce foreign keys automatically. So in our TypeScript code we:

1. **Check referenced IDs exist** before saving.
2. **Use MongoDB transactions** when updating or deleting more than one document together (so either everything succeeds or everything rolls back).

### Collections

#### A. Better Auth Managed Collections (Do NOT write via Mongoose)

Better Auth owns `user`, `session`, `account`, and `verification`:

- **`user`**: `_id`, `name`, `email` (unique), `emailVerified`, `image`, `role` (`"USER"` or `"ADMIN"`, configured as a Better Auth `additionalField` with `defaultValue: "USER"` and `input: false` so no signup request can ever set it), `createdAt`, `updatedAt`. *(Phase 6B optionally adds `bio`.)*
- **`session`**, **`account`**, **`verification`**: managed entirely by Better Auth via the shared `MongoClient` and `db` instance.

#### B. Application Collections (Managed by Mongoose)

1. **`posts`**
   - `_id`: ObjectId
   - `title`: string (3–150 chars)
   - `slug`: string (unique, lowercase URL-friendly)
   - `content`: string (Markdown, 1–50,000 chars)
   - `excerpt`: string (max 300 chars; auto-derived from content if omitted)
   - `coverImageUrl`: string | null (optional, must start with `https://`)
   - `tags`: `string[]` (**embedded**, max 5 tags, lowercase trimmed)
   - `status`: `"DRAFT" | "PUBLISHED"` (default `"DRAFT"`)
   - `authorId`: ObjectId (**referenced** -> `user._id`)
   - `version`: number (starts at `1`, increments by `1` on every edit for concurrency safety)
   - `publishedAt`: Date | null (set when first published)
   - `createdAt`, `updatedAt`: Dates (Mongoose `timestamps: true`)

2. **`comments`**
   - `_id`: ObjectId
   - `postId`: ObjectId (**referenced** -> `posts._id`)
   - `authorId`: ObjectId (**referenced** -> `user._id`)
   - `parentCommentId`: ObjectId | null (**referenced** -> `comments._id`; `null` = top-level comment, non-null = 1-level reply)
   - `content`: string (1–2,000 chars; cleared to `""` when `isDeleted` is `true`)
   - `isEdited`: boolean (default `false`)
   - `isHidden`: boolean (default `false`)
   - `hiddenBy`: ObjectId | null (who hid it: post author or Admin)
   - `hiddenAt`: Date | null
   - `isDeleted`: boolean (default `false`; `true` only when a deleted comment still has replies so UI shows a `[deleted]` placeholder)
   - `deletedAt`: Date | null
   - `createdAt`, `updatedAt`: Dates

3. **Phase 6 Collections** (added only in Phase 6)
   - **`likes`** (6A): `_id`, `postId`, `userId`, `createdAt`
   - **`bookmarks`** (6A): `_id`, `postId`, `userId`, `createdAt`
   - **`reports`** (6B): `_id`, `targetType` (`"POST" | "COMMENT"`), `targetId`, `reporterId`, `reason`, `details`, `status` (`"OPEN" | "RESOLVED" | "DISMISSED"`), `reviewedBy`, `reviewedAt`, `createdAt`, `updatedAt`

### Embedded vs. Referenced (and Why)

| Data | Choice | Why |
| :--- | :--- | :--- |
| `tags` on a post | **Embedded** (`string[]`, max 5) | Tiny fixed-size array always displayed with the post. MongoDB indexes array values directly (multikey index) for fast tag filtering. |
| `authorId` on posts & comments | **Referenced** (`ObjectId`) | If a user changes their name, we don't have to rewrite hundreds of old posts and comments. Also avoids duplicating emails into public documents. |
| `comments` for a post | **Referenced** (separate collection) | A popular post can have thousands of comments, which would risk MongoDB's 16 MB document limit and make pagination, hiding, or editing individual comments slow. |
| `parentCommentId` on replies | **Referenced** (`ObjectId \| null`) | Keeping replies in `comments` with a single parent pointer enforces 1-level nesting cleanly and supports pagination and soft-delete placeholders. |
| `likes`, `bookmarks`, `reports` (Phase 6) | **Referenced** (separate collections) | Prevents unbounded array growth inside `posts` or `user` and lets unique indexes prevent duplicate likes/bookmarks atomically. |

### Indexes (Idempotent `scripts/create-indexes.ts`)

| Collection | Index Keys | Options / Purpose |
| :--- | :--- | :--- |
| `posts` | `{ slug: 1 }` | `{ unique: true }` — fast lookup by slug and guarantees no duplicates |
| `posts` | `{ status: 1, publishedAt: -1, createdAt: -1 }` | Fast public feed (newest / oldest) filtered by `PUBLISHED` |
| `posts` | `{ status: 1, tags: 1, publishedAt: -1 }` | Fast public tag filtering |
| `posts` | `{ authorId: 1, updatedAt: -1 }` | Fast "My Posts" dashboard |
| `posts` | `{ title: "text", excerpt: "text", content: "text", tags: "text" }` | Text search across published posts |
| `comments` | `{ postId: 1, parentCommentId: 1, createdAt: 1 }` | Load top-level comments and replies for a post in order |
| `comments` | `{ parentCommentId: 1 }` | Check quickly whether a comment has replies before deleting |
| `comments` | `{ authorId: 1, createdAt: -1 }` | Lookup comments by author |
| `likes` (6A) | `{ postId: 1, userId: 1 }` | `{ unique: true }` — one like per user per post |
| `bookmarks` (6A) | `{ userId: 1, postId: 1 }` | `{ unique: true }` — one bookmark per user per post |
| `reports` (6B) | `{ status: 1, createdAt: -1 }` | Admin moderation queue sorted by open reports |

### Delete Rules & Where Transactions Are Needed

1. **Better Auth account/session operations**: Passing the shared `MongoClient` to `mongodbAdapter(db, { client })` lets Better Auth wrap multi-document sign-up/session operations in transactions.
2. **Delete a Post (`DELETE /api/posts/[id]`) — Transaction required**:
   - Inside `session.withTransaction(...)`: delete the post document, delete all `comments` where `postId` matches, and (in Phase 6) delete related `likes`, `bookmarks`, and `reports`.
3. **Delete a Comment (`DELETE /api/comments/[id]`) — Transaction required**:
   - Inside `session.withTransaction(...)`:
     - Check if the comment has replies (`comments.exists({ parentCommentId: comment._id })`).
     - **Has replies**: update the comment in place (`isDeleted: true`, `deletedAt: now`, `content: ""`) so replies remain attached under a `"Comment deleted"` placeholder.
     - **No replies**: hard-delete the comment document (and any Phase 6 reports targeting it). If this was a reply whose parent has `isDeleted: true` and now has `0` remaining replies, also clean up the orphaned `[deleted]` parent inside the same transaction.

### Database Entity-Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ SESSION : "owns (Better Auth)"
    USER ||--o{ ACCOUNT : "has (Better Auth)"
    USER ||--o{ POST : "authors"
    USER ||--o{ COMMENT : "writes"
    POST ||--o{ COMMENT : "has"
    COMMENT ||--o{ COMMENT : "replies (1 level)"
    USER ||--o{ LIKE : "gives (6A)"
    POST ||--o{ LIKE : "receives (6A)"
    USER ||--o{ BOOKMARK : "saves (6A)"
    POST ||--o{ BOOKMARK : "saved in (6A)"
    USER ||--o{ REPORT : "submits (6B)"

    USER {
        objectId _id PK
        string name
        string email UK
        string role
    }
    POST {
        objectId _id PK
        string title
        string slug UK
        string content
        string excerpt
        string coverImageUrl
        string[] tags
        string status
        objectId authorId FK
        int version
        date publishedAt
    }
    COMMENT {
        objectId _id PK
        objectId postId FK
        objectId authorId FK
        objectId parentCommentId FK
        string content
        boolean isEdited
        boolean isHidden
        boolean isDeleted
    }
    LIKE {
        objectId _id PK
        objectId postId FK
        objectId userId FK
    }
    BOOKMARK {
        objectId _id PK
        objectId postId FK
        objectId userId FK
    }
    REPORT {
        objectId _id PK
        string targetType
        objectId targetId
        objectId reporterId FK
        string reason
        string status
    }
```

---

## 3. REST API Table

All cookie-authenticated `POST`, `PUT`, `PATCH`, and `DELETE` endpoints validate the `Origin` header before processing. All JSON responses omit password hashes, other users' emails, and stack traces.

### Better Auth Endpoints (Mounted at `/api/auth/[...all]`)

| Method | URL | Request Body | Response (`2xx`) | Allowed Users | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/sign-up/email` | `{ name, email, password }` | `200` `{ user, token }` (`role` always `"USER"`) | Guest | `400`, `403` (bad Origin), `422` (duplicate email/weak password) |
| `POST` | `/api/auth/sign-in/email` | `{ email, password }` | `200` `{ user, token }` + `Set-Cookie` | Guest | `400`, `401` (invalid credentials), `403` (bad Origin) |
| `POST` | `/api/auth/sign-out` | `{}` | `200` `{ success: true }` + clears cookie | Signed-in User / Admin | `403` (bad Origin) |
| `GET` | `/api/auth/get-session` | — | `200` `{ session, user }` or `null` | Everyone | `500` |

### Application Endpoints (Phases 1–5)

| Method | URL | Request (Query / Body) | Response (`2xx`) | Allowed Users | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | — | `200` `{ ok: true, db: "connected" }` | Everyone | `503` (DB unreachable) |
| `GET` | `/api/posts` | Query: `q?`, `tag?`, `sort?=newest\|oldest`, `page?=1`, `limit?=10` | `200` `{ items, page, limit, total, totalPages }` (published only) | Everyone | `400` (invalid query) |
| `POST` | `/api/posts` | `{ title, content, excerpt?, coverImageUrl?, tags?, status? }` | `201` `{ post }` (`version: 1`) | User, Admin | `400`, `401`, `403` (bad Origin), `422` |
| `GET` | `/api/posts/mine` | Query: `status?=DRAFT\|PUBLISHED`, `page?`, `limit?` | `200` `{ items, page, limit, total, totalPages }` | User, Admin (own posts only) | `400`, `401` |
| `GET` | `/api/posts/by-slug/[slug]` | — | `200` `{ post }` (`DRAFT` only if caller is author) | Everyone (published) / Post Author (draft) | `404` (missing or unauthorized draft) |
| `PATCH` | `/api/posts/[id]` | `{ version, title?, content?, excerpt?, coverImageUrl?, tags?, status? }` | `200` `{ post }` (`version` incremented) | Post Author only | `400` (bad ObjectId/body), `401`, `403` (not author or bad Origin), `404`, `409` (stale `version`) |
| `DELETE` | `/api/posts/[id]` | — | `200` `{ deleted: true }` (post + comments in transaction) | Post Author or Admin | `400`, `401`, `403` (not author/Admin or bad Origin), `404` |
| `GET` | `/api/posts/[id]/comments` | Query: `page?=1`, `limit?=20` | `200` `{ items, total }` (top-level + 1-level replies; hidden/deleted masked) | Everyone (if post is published) | `400`, `404` (post missing or draft) |
| `POST` | `/api/posts/[id]/comments` | `{ content, parentCommentId? }` | `201` `{ comment }` | User, Admin (on published post) | `400` (bad ID / >1 level reply), `401`, `403` (bad Origin), `404` (post/parent missing or draft) |
| `PATCH` | `/api/comments/[id]` | `{ content }` | `200` `{ comment }` (`isEdited: true`) | Comment Author only | `400`, `401`, `403` (not author or bad Origin), `404`, `409` (cannot edit deleted) |
| `DELETE` | `/api/comments/[id]` | — | `200` `{ deleted: true, placeholder: boolean }` | Comment Author only | `400`, `401`, `403` (not author or bad Origin), `404` |
| `PATCH` | `/api/comments/[id]/visibility` | `{ isHidden: boolean }` | `200` `{ comment }` | Post Author (of that post) or Admin | `400`, `401`, `403` (not post author/Admin or bad Origin), `404` |

### Phase 6 Endpoints (Extras)

| Method | URL | Request | Response (`2xx`) | Allowed Users | Error Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/posts/[id]/like` | `{}` | `200` `{ liked: boolean, likeCount: number }` | User, Admin (published post) | `400`, `401`, `403`, `404` |
| `POST` | `/api/posts/[id]/bookmark` | `{}` | `200` `{ bookmarked: boolean }` | User, Admin (published post) | `400`, `401`, `403`, `404` |
| `GET` | `/api/bookmarks` | Query: `page?`, `limit?` | `200` `{ items, page, limit, total }` | User, Admin (own bookmarks) | `401` |
| `GET` | `/api/users/[id]` | — | `200` `{ author: { id, name, bio }, posts }` | Everyone (published posts only) | `400`, `404` |
| `POST` | `/api/reports` | `{ targetType, targetId, reason, details? }` | `201` `{ report }` | User, Admin | `400`, `401`, `403`, `404` |
| `GET` | `/api/admin/reports` | Query: `status?` | `200` `{ items }` | Admin only | `401`, `403` |
| `PATCH` | `/api/admin/reports/[id]` | `{ status: "RESOLVED" \| "DISMISSED" }` | `200` `{ report }` | Admin only | `400`, `401`, `403`, `404` |
| `GET` | `/feed.xml` | — | `200` XML RSS feed (published posts) | Everyone | `500` |

---

## 4. Permission Table

| Action | Guest | User (Signed-in) | Post Author (Own Post) | Comment Author (Own Comment) | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Read published posts & public feed | Yes | Yes | Yes | Yes | Yes |
| Read comments on published posts | Yes | Yes | Yes | Yes | Yes |
| Read another user's `DRAFT` post | No | No | Yes (own only) | No | No |
| Register / Login | Yes | — | — | — | — |
| Create a post | No | Yes | Yes | Yes | Yes |
| Edit a post | No | No | **Yes (only author)** | No | **No** |
| Delete a post | No | No | Yes | No | Yes |
| Create a comment / 1-level reply | No | Yes | Yes | Yes | Yes |
| Edit a comment | No | No | No | **Yes (only author)** | No |
| Delete a comment | No | No | No | Yes | No *(open question)* |
| Hide / unhide a comment on a post | No | No | Yes (on their post) | No | Yes (any post) |
| Like / Bookmark / Report (Phase 6) | No | Yes | Yes | Yes | Yes |
| View & resolve reports (Phase 6) | No | No | No | No | Yes |
| Create first Admin | CLI script only (`make-admin.ts`) | — | — | — | — |

---

## 5. Pages and Components (Server vs. Client)

In Next.js App Router, **Server Components** run only on the server (great for reading cookies, checking auth safely, fetching MongoDB data, and keeping bundle size small). **Client Components** (`"use client"`) run in the browser too (needed for `useState`, form inputs, typing previews, and button clicks).

### Pages (`src/app/**`)

| Route | Server or Client | Purpose & Server Security Check |
| :--- | :--- | :--- |
| `/` (`page.tsx`) | **Server** | Renders initial published feed from DB (`searchParams`: `q`, `tag`, `sort`, `page`). Never queries drafts. |
| `/posts/[slug]` (`page.tsx`) | **Server** | Loads post by slug. If `DRAFT` and caller is not `authorId`, calls `notFound()`. Renders safe Markdown + passes initial comments to client section. |
| `/register` (`page.tsx`) | **Server** (wraps Client `AuthForm`) | Redirects to `/dashboard` if already logged in. |
| `/login` (`page.tsx`) | **Server** (wraps Client `AuthForm`) | Redirects to `/dashboard` if already logged in. |
| `/dashboard` (`page.tsx`) | **Server** | Checks session on server; redirects to `/login` if guest. Loads current user's drafts and published posts. |
| `/posts/new` (`page.tsx`) | **Server** (wraps Client `MarkdownEditor`) | Checks session on server; redirects to `/login` if guest. |
| `/posts/[slug]/edit` (`page.tsx`) | **Server** (wraps Client `MarkdownEditor`) | Checks session + `post.authorId === session.user.id` on server; returns `404`/forbidden if not author. |
| `/bookmarks` (`page.tsx`, 6A) | **Server** | Checks session on server; lists saved published posts. |
| `/authors/[id]` (`page.tsx`, 6B) | **Server** | Public profile (safe fields only, never email) + author's published posts. |
| `/admin` (`page.tsx`, 6B) | **Server** (wraps Client `AdminModerationTable`) | Checks `session.user.role === "ADMIN"` on server; returns `403`/not-found otherwise. |

### Components (`src/components/**`)

| Component | Server or Client | Why |
| :--- | :--- | :--- |
| `Navbar.tsx` | **Server** (with small Client mobile menu/logout button) | Reads session on server so there is no login flicker; mobile drawer toggle uses Client state. |
| `Footer.tsx`, `PostCard.tsx`, `EmptyState.tsx`, `ErrorBanner.tsx`, `LoadingSkeleton.tsx` | **Server** (pure UI; reusable inside Client components too) | No browser-only hooks required. |
| `MarkdownRenderer.tsx` | **Shared / Server-safe** | Uses `react-markdown` without `rehype-raw` and validates link/image URLs. Runs on Server for `/posts/[slug]` and inside Client `MarkdownEditor` preview. |
| `SearchFilterBar.tsx`, `Pagination.tsx` | **Client** | Updates URL query params (`useRouter`, `useSearchParams`) for search, tag filter, sort, and page changes. |
| `AuthForm.tsx` | **Client** | Controlled inputs, validation messages, calls `authClient.signIn.email` / `signUp.email`. |
| `MarkdownEditor.tsx` | **Client** | Live Write/Preview toggle, tag chip input (max 5), cover URL input, submits `POST`/`PATCH` and handles `409` version conflicts. |
| `DeletePostButton.tsx` | **Client** | Confirmation prompt + `DELETE /api/posts/[id]` call. |
| `CommentSection.tsx`, `CommentItem.tsx`, `CommentForm.tsx` | **Client** | Interactive reply toggle, inline edit, delete (with placeholder update), hide/unhide button, loading & error states. |
| `LikeButton.tsx`, `BookmarkButton.tsx`, `ReportModal.tsx`, `AdminModerationTable.tsx`, `ThemeToggle.tsx` (Phase 6) | **Client** | Interactive toggles, modal state, and `localStorage`/class toggle for dark mode. |

---

## 6. Security Risks & How Each Is Handled

| Risk | How Inkwell Handles It |
| :--- | :--- |
| **Privilege escalation on signup** | Better Auth `role` field uses `defaultValue: "USER"` and `input: false`. No API route accepts or updates `role`. Only `scripts/make-admin.ts` (run directly in terminal) promotes an Admin. |
| **Broken access control / IDOR** | Every protected API route and Server Component checks session, role, and ownership (`post.authorId`, `comment.authorId`, or `ADMIN`) on the server. `proxy.ts` is only for UX convenience. |
| **Draft & hidden content leaks** | Public feed, search, tags, RSS, sitemap, and `GET /api/posts/by-slug/[slug]` hardcode `status: "PUBLISHED"` unless the requester is verified as that post's `authorId`. Hidden comments replace body text with a placeholder (`"[Comment hidden]"`). |
| **CSRF on cookie-auth writes** | Every `POST`, `PUT`, `PATCH`, and `DELETE` route checks the `Origin` header against `ALLOWED_ORIGINS` / `APP_URL` and rejects missing or untrusted origins with `403`. |
| **XSS in Markdown & URLs** | Never use `dangerouslySetInnerHTML`. Never enable raw HTML in `react-markdown`. Custom URL validator rejects `javascript:`, `data:`, `vbscript:`, allowing only `https:` for images (`coverImageUrl` & Markdown images) and `http:`/`https:` (or relative `/`) for links. |
| **NoSQL injection & mass assignment** | Validate every request body and query with strict Zod schemas (`.strict()`), validate every ID with `mongoose.Types.ObjectId.isValid`, pick only allowed fields explicitly, and never pass `req.json()` directly into Mongoose queries. |
| **Author spoofing** | `authorId` / `reporterId` / `userId` always come from the verified server session — never from the request body. |
| **Data corruption on concurrent edits** | `posts` carries an integer `version`. `PATCH /api/posts/[id]` filters by `{ _id, version }` and increments `version`, returning `409 Conflict` if another edit happened first. |
| **Orphaned records on delete** | Post deletion and comment deletion run inside MongoDB transactions (`client.startSession()` + `withTransaction`). |
| **Secrets & test DB accidents** | `.env*` is gitignored (`.env.example` has placeholders only). Secrets are never logged or returned. Tests refuse to run unless using an in-memory replica set or `TEST_MONGODB_URI` whose database name ends in `_test`. |
| **Sensitive data & error leaks** | Public responses project only `{ id, name }` for authors — never password hashes, other users' emails, or raw stack traces. |
| **Brute-force / abuse (Phase 7)** | Rate limiting on auth and write routes + security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP). |

---

## 7. The 8-Phase Build Order

Each phase ends with: tests, `npm run lint`, `npx tsc --noEmit`, `npm run build`, fixing any issues, and updating `docs/PROGRESS.md`. **Phases 1–5 deliver a complete, working app without any Phase 6 extras.**

1. **Phase 1 — Foundation and Database**
   - Install core packages (`mongoose`, `mongodb`, `zod`, `vitest`, `mongodb-memory-server`, etc.).
   - Add `.env.example`, `src/lib/env.ts`, `src/lib/db.ts` (one cached `MongoClient` + Mongoose connection), `src/lib/api-response.ts`, `src/lib/slug.ts`, `src/lib/markdown.ts`.
   - Define `Post` and `Comment` Mongoose models + strict Zod schemas.
   - Create `scripts/create-indexes.ts`, `GET /api/health`, `vitest.config.ts`, `tests/helpers/test-db.ts`, and initial unit/DB tests.

2. **Phase 2 — Auth and Roles**
   - Install `better-auth` and wire `mongodbAdapter(db, { client })` with `role` (`"USER"` default, `input: false`).
   - Mount `/api/auth/[...all]/route.ts`, add `src/lib/auth-client.ts`, `src/lib/security.ts` (`Origin` verification, `requireUser`, `requireAdmin`, `validateObjectId`), and `src/proxy.ts`.
   - Build `scripts/make-admin.ts` CLI script and write auth/role/Origin integration tests.

3. **Phase 3 — Posts API**
   - Implement `GET /api/posts` (published only, text search, tag filter, newest/oldest sort, pagination), `POST /api/posts`, `GET /api/posts/mine`, `GET /api/posts/by-slug/[slug]`, `PATCH /api/posts/[id]` (author-only + `version` check), and `DELETE /api/posts/[id]` (author or Admin, transactional).
   - Write full integration tests for CRUD, slug uniqueness, draft privacy, concurrency (`409`), and authorization.

4. **Phase 4 — Comments API**
   - Implement `GET /api/posts/[id]/comments`, `POST /api/posts/[id]/comments` (published posts only, max 1 reply level), `PATCH /api/comments/[id]` (author-only), `DELETE /api/comments/[id]` (author-only, transactional placeholder when replies exist), and `PATCH /api/comments/[id]/visibility` (post author or Admin hide/unhide).
   - Write integration tests for nesting limits, hide/unhide permissions, and deleted-with-replies placeholders.

5. **Phase 5 — User Interface**
   - Install `react-markdown` (and `lucide-react` if desired for icons).
   - Build responsive UI (360px+): `Navbar`, `Footer`, Home feed (search, tags, sort, pagination), Post reader + Comment thread UI, Register & Login pages, Markdown Editor with live preview, My Posts dashboard, plus loading skeletons, empty states, and error banners.
   - Verify end-to-end flows across Phases 1–5.

6. **Phase 6 — Extras (6A, 6B, 6C)**
   - **6A (Engagement):** `Like` & `Bookmark` models, `/api/posts/[id]/like`, `/api/posts/[id]/bookmark`, `/api/bookmarks`, `LikeButton`, `BookmarkButton`, `/bookmarks` page.
   - **6B (Community & Moderation):** Public author profile (`/authors/[id]` + `/api/users/[id]`), `Report` model, `/api/reports`, `/api/admin/reports`, `/admin` moderation dashboard.
   - **6C (SEO & Theme):** Dynamic `generateMetadata` on post/author pages, `sitemap.ts`, `robots.ts`, RSS `/feed.xml`, and Dark Mode (`ThemeToggle` + Tailwind dark styles).

7. **Phase 7 — Testing, Security and CI**
   - Add rate limiting (`src/lib/rate-limit.ts`), security headers in `next.config.ts`, negative security tests (XSS Markdown payloads, NoSQL injection objects, CSRF Origin checks, role tampering, draft leaks).
   - Set up `.github/workflows/ci.yml` to run lint, typecheck, tests, and build.

8. **Phase 8 — Vercel Deployment**
   - Configure production MongoDB Atlas connection & run `create-indexes` and `make-admin` against production DB.
   - Set Vercel environment variables (`MONGODB_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ALLOWED_ORIGINS`), deploy to Vercel, and run post-deploy smoke verification.

---

## 8. Open Questions (Before Starting Phase 1)

1. **Admin deleting comments:** Requirement 4 states *"Authors edit and delete their own comments. The post author or Admin can hide a comment on that post, and can unhide it."* Should **Admin** only hide/unhide comments (preserving audit trail), or should Admin also be allowed to **delete** any comment?
2. **Post author deleting comments:** Similarly, can a **post author** only hide/unhide comments on their post, or should they also be able to delete comments on their post?
3. **Slug stability on edit:** When an author edits a post's title, should its `slug` stay permanent (so existing links never break), or regenerate if the post is still a `DRAFT`? *(Recommended: regenerate slug on title change only while `DRAFT`; keep `slug` locked once `PUBLISHED`.)*
4. **Unpublishing a post:** Can an author switch a `PUBLISHED` post back to `DRAFT` via edit? *(Recommended: yes, and once back in `DRAFT`, it immediately disappears from public feeds/search/comments.)*
5. **Comment delete when hidden:** If a post author or Admin hides a comment, should the comment's original author still be allowed to delete (or edit) it? *(Recommended: allow deleting own hidden comment, block editing while hidden.)*
6. **Comment pagination:** On `/posts/[slug]`, do you want all comments loaded at once initially, or paginated top-level comments (e.g., 20 per page with their replies)?
