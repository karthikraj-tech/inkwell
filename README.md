# Inkwell

Inkwell is a full-stack editorial blog platform with comments, replies, moderation, likes, bookmarks, and SEO feeds. It is built with Next.js 16 (App Router), TypeScript, Tailwind CSS, MongoDB with Mongoose, Better Auth, Zod, and Vitest.

---

## Features Built

- **Authentication & Roles:** Email/password registration (min 8-char password), login, logout, and session checks via Better Auth. Roles (`USER`, `ADMIN`) cannot be set or changed by clients — the first Admin is promoted only via CLI script (`npm run make-admin -- email`). Rate limiting is enabled in both development and production.
- **Posts Management:** Create, read, edit, publish, unpublish, and delete posts with title, unique URL-safe slug (locked once published), Markdown content, auto-derived excerpt, optional HTTPS cover image URL, up to 5 tags, `DRAFT`/`PUBLISHED` status, and atomic optimistic concurrency (`version`, returning `409 Conflict` on stale edits).
- **Public Feed & Discovery:** Published-only feed with keyword search (`$text` index), topic tag filtering, newest/oldest sorting, and pagination (max page size `50`). Filters live in the URL query string.
- **Comments & Moderation:** Paginated top-level comments and bounded 1-level replies on published posts only. Comment authors can edit (showing an **Edited** badge) and delete (keeping a `[Comment deleted]` placeholder when replies exist). Post authors and Admins can hide/unhide comments, and hidden/deleted text is never sent to unauthorized viewers. Per-user rate limiting prevents comment spam.
- **Likes, Bookmarks & Profiles:** Separate collections with unique compound indexes, idempotent `PUT`/`DELETE` APIs, private bookmarks page (`/bookmarks`), editable bio, and public author profiles (`/authors/[id]`) that never expose email addresses.
- **Reporting & Admin Dashboard:** Users can report posts and comments once each (`409` on duplicates). Admins have `/admin` with open report counts, hide/restore/dismiss actions, and an immutable `moderation_logs` audit trail. Authors cannot undo an Admin hide on a post or unhide a comment hidden by an Admin.
- **SEO, Reading Time & Dark Mode:** Per-post Open Graph/Twitter metadata (`noindex` for drafts/hidden posts), dynamic `sitemap.xml`, `robots.txt`, XML-escaped uncached RSS feed (`/feed.xml`), reading-time estimates, and persistent light/dark mode (`ThemeToggle`).
- **Responsive UI:** Editorial light/dark design with a single deep-teal accent, `360px`-safe layouts, Write/Preview Markdown editor, unsaved-changes warnings, `409` conflict recovery preserving typed text, loading skeletons, empty/error states, confirmation dialogs, and toasts.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 16 (App Router, Route Handlers, Node.js runtime) |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS v4 |
| Database | MongoDB Atlas / local replica set with Mongoose 9 & MongoDB driver 7.9 |
| Authentication | Better Auth 1.7 + `@better-auth/mongo-adapter` |
| Validation | Zod 4 (strict schemas) |
| Markdown | `react-markdown` + `remark-gfm` (raw HTML skipped, safe URLs only) |
| Testing | Vitest 4 + `mongodb-memory-server` replica set |
| CI | GitHub Actions |

---

## Architecture Diagram

```mermaid
flowchart TD
    Browser["Browser (React Server & Client Components)"]
    Pages["App Router Pages (/, /posts/[slug], /dashboard, /admin, /bookmarks, /authors/[id])"]
    API["REST API Route Handlers (/api/posts, /api/comments, /api/reports, /api/admin/*, /api/auth/*)"]
    Security["Server Security Layer (Origin check, requireUser, requireAdmin, Zod validation)"]
    Services["Shared Read Services (src/lib/posts.ts, comments.ts, moderation.ts)"]
    Auth["Better Auth (shared MongoClient + transactions)"]
    Mongo[("MongoDB Replica Set / Atlas")]

    Browser -->|GET HTML| Pages
    Browser -->|POST / PUT / PATCH / DELETE JSON| API
    Pages --> Services
    API --> Security
    Security --> Auth
    Security --> Services
    Auth --> Mongo
    Services --> Mongo
```

---

## Database Schema Diagram

```mermaid
erDiagram
    USER ||--o{ SESSION : "owns (Better Auth)"
    USER ||--o{ ACCOUNT : "has (Better Auth)"
    USER ||--o{ POST : "authors"
    USER ||--o{ COMMENT : "writes"
    POST ||--o{ COMMENT : "has"
    COMMENT ||--o{ COMMENT : "replies (1 level)"
    USER ||--o{ LIKE : "gives"
    POST ||--o{ LIKE : "receives"
    USER ||--o{ BOOKMARK : "saves"
    POST ||--o{ BOOKMARK : "saved in"
    USER ||--o{ REPORT : "submits"
    USER ||--o{ MODERATION_LOG : "records (Admin)"

    USER {
        objectId _id PK
        string name
        string email UK
        string role
        string bio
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
        boolean isHidden
        objectId authorId FK
        int version
        date publishedAt
    }
    COMMENT {
        objectId _id PK
        objectId postId FK
        objectId authorId FK
        objectId parentId FK
        string content
        boolean isEdited
        boolean isHidden
        string hiddenByRole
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
        objectId postId FK
        objectId reporterId FK
        string reason
        string status
    }
    MODERATION_LOG {
        objectId _id PK
        objectId actorId FK
        string action
        string targetType
        objectId targetId
        objectId reportId
        string note
    }
```

---

## Permissions Table

| Action | Guest | User | Post Author | Comment Author | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Read visible published posts & comments | Yes | Yes | Yes | Yes | Yes |
| Read own drafts / Admin-hidden posts | No | No | Yes (own) | No | Hidden only (no drafts) |
| Create post | No | Yes | Yes | Yes | Yes |
| Edit / publish / unpublish post | No | No | Yes (own; cannot undo Admin hide) | No | No |
| Delete post | No | No | Yes (own) | No | Yes (any) |
| Comment / 1-level reply (published & visible post) | No | Yes | Yes | Yes | Yes |
| Edit comment (`Edited` label) | No | No | No | Yes (own; not hidden/deleted) | No |
| Delete comment | No | No | No | Yes (own) | No |
| Hide / unhide comment | No | No | Yes (cannot unhide Admin-hidden) | No | Yes (any) |
| Like / Bookmark / Report | No | Yes | Yes | Yes | Yes |
| View & resolve Admin moderation dashboard | No | No | No | No | Yes |
| Promote user to Admin | CLI script only (`npm run make-admin -- email`) | — | — | — | — |

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your values (never commit `.env`):

- `MONGODB_URI` — MongoDB Atlas or local replica set connection string.
- `TEST_MONGODB_URI` — Optional dedicated test URI for local/CI tests only (do **not** set on Vercel; database name **must** end in `_test`).
- `BETTER_AUTH_SECRET` — Random signing secret (minimum 32 characters).
- `BETTER_AUTH_URL` — Canonical app URL (e.g., `http://localhost:3000` locally, `https://your-domain.com` in production). Used for trusted Origin checks, canonical links, `robots.txt`, `sitemap.xml`, and `/feed.xml`. Required in production — never guessed from `VERCEL_URL`.
- `ALLOWED_ORIGINS` *(optional)* — Extra comma-separated **exact** origins allowed for cookie-authenticated write requests. Wildcards such as `https://*.vercel.app` are rejected.

---

## Local Setup (PowerShell)

```powershell
# 1. Install dependencies
npm install

# 2. Create local environment file and edit it with your values
Copy-Item .env.example .env

# 3. Create MongoDB indexes (safe to run multiple times)
npm run db:indexes

# 4. Optional: seed demo data into your dev database (safe to run twice)
npm run db:seed

# 5. Start the development server
npm run dev
```

To promote an existing registered user to `ADMIN` (no web endpoint can do this):

```powershell
npm run make-admin -- you@example.com
```

---

## API Documentation

Full endpoint reference, request/response shapes, privacy rules, rate limits, and error codes are documented in [docs/API.md](./docs/API.md).

---

## Running Tests & Checks

```powershell
npm test          # Vitest + temporary mongodb-memory-server replica set
npm run typecheck # TypeScript strict check (tsc --noEmit)
npm run lint      # ESLint
npm run build     # Production Next.js build
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `lint`, `typecheck`, `test`, standalone idempotent index verification against `mongodb-memory-server`, and `build` on pushes and pull requests using dummy CI-only values.

---

## Screenshots

- *Placeholder:* Home feed (light & dark mode) — `docs/screenshots/home-feed.png`
- *Placeholder:* Post page with comments & replies — `docs/screenshots/post-page.png`
- *Placeholder:* Markdown editor (Write & Preview tabs) — `docs/screenshots/editor.png`
- *Placeholder:* My Posts dashboard & Admin moderation dashboard — `docs/screenshots/dashboard-admin.png`

---

## Known Limitations

- **MongoDB-backed rate limits & client IP headers:** Both Better Auth (`rateLimit`) and comment creation (`comment_rate_limits` with TTL cleanup) store counters in MongoDB so limits are shared across serverless instances. On Vercel, edge-overwritten headers (`x-vercel-forwarded-for`, `x-real-ip`, `x-forwarded-for`) identify clients while multi-value spoofed `x-forwarded-for` chains are rejected. If you deploy behind another reverse proxy without single-IP overwriting, Better Auth falls back to a shared per-path bucket in production.
- **No email flows or file uploads:** Password reset emails, email verification, and image/file uploads are intentionally excluded (cover images use HTTPS URLs only).
- **Manual first Admin & indexes:** The first Admin account (`npm run make-admin -- email`) and database indexes (`npm run db:indexes`) must be run explicitly from the command line. Both scripts preserve any `MONGODB_URI` already set in your terminal, print only the database name, and ask for confirmation.

---

## What I Learned

- **Sharing one database connection:** Caching a single Mongoose connection on `globalThis` and passing its `MongoClient` to Better Auth prevents connection exhaustion in Next.js dev mode and keeps multi-document transactions working.
- **Defense in depth for permissions:** Hiding buttons in React is only UX; every protected API Route Handler and Server Component must verify the session, read the fresh `role` from MongoDB, and check ownership on the server.
- **Transactions & data integrity without foreign keys:** Deleting posts (with comments, likes, bookmarks, and reports), deleting comments (keeping `[Comment deleted]` placeholders when replies exist), and recording Admin moderation actions all stay consistent inside MongoDB transactions.
- **Preventing subtle leaks:** Returning `404` instead of `403` for drafts and Admin-hidden posts, stripping hidden/deleted comment text before sending JSON, skipping raw HTML in Markdown, escaping XML in RSS feeds, and validating `Origin` headers on every write request all close real-world security gaps.
