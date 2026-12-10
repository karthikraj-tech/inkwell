# Inkwell — Build Progress

Current Status: **Phase 1 Complete & Verified (Ready for Phase 2)**

## Phase Checklist

- [x] **Phase 0 — Planning:** Architecture and 8-phase plan saved in [PLAN.md](./PLAN.md).
- [x] **Phase 1 — Foundation and Database:** Environment config, cached MongoDB/Mongoose connection, `Post` and `Comment` (with `postId` and optional `parentId`) models + strict Zod schemas, `roles.ts` plan, `db:indexes` script (Better Auth + app indexes), `GET /api/health`, `.env.example`, `.gitignore`, and Vitest with `mongodb-memory-server` replica set + `_test` DB guard.
- [ ] **Phase 2 — Auth and Roles:** Better Auth with MongoDB adapter, `USER`/`ADMIN` roles, `make-admin.ts`, Origin & session security helpers, `src/proxy.ts`.
- [ ] **Phase 3 — Posts API:** Public feed (search, tag filter, sort, pagination), author drafts/dashboard API, post CRUD with optimistic concurrency (`version`) and transactional delete.
- [ ] **Phase 4 — Comments API:** Comments & 1-level replies, edit/delete (placeholder when replies exist), hide/unhide moderation.
- [ ] **Phase 5 — User Interface:** Home feed, post reader, register/login, Markdown editor with preview, My Posts dashboard, responsive 360px+ layout.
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
