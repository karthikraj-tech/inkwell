# Inkwell — Build Progress

Current Status: **Phase 5 Complete (Phases 1–5 deliver the full core app; ready for Phase 6 extras when requested)**

## Phase Checklist

- [x] **Phase 0 — Planning:** Architecture and 8-phase plan saved in [PLAN.md](./PLAN.md).
- [x] **Phase 1 — Foundation and Database:** Environment config, cached MongoDB/Mongoose connection, `Post` and `Comment` (with `postId` and optional `parentId`) models + strict Zod schemas, `roles.ts` plan, `db:indexes` script (Better Auth + app indexes), `GET /api/health`, `.env.example`, `.gitignore`, and Vitest with `mongodb-memory-server` replica set + `_test` DB guard.
- [x] **Phase 2 — Auth and Roles:** Better Auth email/password (min 8 chars) at `/api/auth/[...all]`, shared `MongoClient` with transactions, `role` locked (`input: false` + `before` hook), rate limiting enabled in dev/test/prod (`memory` storage, stricter limits on sign-in/sign-up), `requireUser`/`requireAdmin`/ownership/Origin helpers reading fresh role from MongoDB, CLI `npm run make-admin -- email`, `/api/me` and `/api/admin/check`, minimal `/register`, `/login`, and `/logout` screens.
- [x] **Phase 3 — Posts API:** Public feed (`GET /api/posts` with published-only filter, text search, tag filter, newest/oldest sort, max page size 50), `GET /api/posts/by-slug/[slug]` and `GET /api/posts/[id]` (404 on someone else's draft), `GET /api/posts/mine`, `POST /api/posts` (race-safe unique slugs), `PATCH /api/posts/[id]` (author-only, published slug stays locked, atomic `version` concurrency check returning `409` when stale, publish/unpublish), `DELETE /api/posts/[id]` (author or Admin, transactional cascade delete with comments), idempotent `npm run db:seed`, and [API.md](./API.md).
- [x] **Phase 4 — Comments API:** `GET/POST /api/posts/[id]/comments` (published-only, paginated top-level comments + bounded 1-level replies via batched aggregation, cross-post & depth checks, per-user rate limit `10/60s`), `PATCH/DELETE /api/comments/[id]` (comment author only, `isEdited` flag, transactional delete with `[Comment deleted]` placeholder when replies exist and orphaned-parent cleanup), `PATCH /api/comments/[id]/visibility` (post author or Admin hide/unhide, never sends hidden/deleted text to unauthorized users), tests, and updated [API.md](./API.md).
- [x] **Phase 5 — User Interface:** Clean editorial design (single deep-teal accent, readable `70ch` line width, visible focus states, labeled forms, 360px-safe responsive header & layouts), shared read services (`queryPublicPosts`, `queryPublishedTags`, `queryMyPosts`, `getPostForViewerBySlug`, `getPostForViewerById`, `queryPostComments`), server-rendered safe `MarkdownRenderer` (`react-markdown` + `remark-gfm`, `skipHtml`, strict URL filtering), Home feed with URL-synced search/tags/sort/pagination, Post page with comments (reply, edit, delete, hide/unhide per role), Register/Login/Logout, Markdown Editor (Write/Preview tabs, tags, Save draft/Publish/Unpublish, unsaved-changes warning, `409` conflict keeping typed text), My Posts dashboard, loading skeletons, empty/error states, toasts, confirmation dialogs, and 404/error pages.
- [ ] **Phase 6 — Extras (6A, 6B, 6C):**
  - [ ] **6A:** Likes and bookmarks
  - [ ] **6B:** Author profiles, reporting, Admin moderation dashboard
  - [ ] **6C:** SEO metadata, sitemap, robots, RSS feed, dark mode
- [ ] **Phase 7 — Testing, Security and CI:** Rate limiting, security headers, negative security tests, GitHub Actions CI.
- [ ] **Phase 8 — Vercel Deployment:** Production MongoDB Atlas setup, indexes, env vars, Vercel deployment & smoke verification.

## Verification Log

| Date | Phase | Checks Run | Notes |
| :--- | :--- | :--- | :--- |
| 2026-12-10 | Phase 0 | Planning only | Saved [PLAN.md](./PLAN.md) and initialized `docs/PROGRESS.md`. No application code written yet. |
| 2026-12-10 | Phase 1 | `npm test` (16/16 passed), `npm run typecheck`, `npm run lint`, `npm run build` | Offline checks passed with `mongodb-memory-server` replica set (`inkwell_test`). |
| 2026-12-10 | Phase 1 (Live DB) | `npm run db:indexes` (run twice, idempotent), `GET /api/health` (`HTTP 200`, `{"status":"ok"}`) | Created and verified Better Auth + `Post` + `Comment` indexes on MongoDB Atlas and confirmed live `/api/health` without leaking connection details. |
| 2026-12-10 | Phase 2 | `npm test` (25/25 passed), `npm run typecheck`, `npm run lint`, `npm run build` | Verified Better Auth, role lock, Origin checks, fresh DB role lookup, CLI `make-admin`, and rate limiting. |
| 2026-12-10 | Phase 3 | `npm test` (31/31 passed), `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:seed` (run twice) | Verified public feed/search/tags/sort/pagination, draft `404` vs published edit `403`, concurrent unique slugs, locked published URLs, atomic `version` `409`, transactional delete, and idempotent seeding on `inkwell_dev` (`createdPosts=6` -> `createdPosts=0`). |
| 2026-12-19 | Phase 4 | `npm test` (35/35 passed), `npm run typecheck`, `npm run lint`, `npm run build` | Verified comments & bounded 1-level replies, draft blocking, cross-post & depth rejection, role permissions, `isEdited`, deleted placeholder + orphan cleanup, hidden text redaction, length validation, and per-user rate limit (`429`). |
| 2026-12-19 | Phase 5 | `npm test` (37/37 passed), `npm run typecheck`, `npm run lint`, `npm run build` | Added `markdown-safety.test.ts`, fixed React 19 `set-state-in-effect` lint error in `FeedControls` via `key`, and verified all UI routes build cleanly. |
