# Inkwell — Build Progress

Current Status: **Planning Complete (Phase 1 not started yet)**

## Phase Checklist

- [x] **Phase 0 — Planning:** Architecture and 8-phase plan saved in [PLAN.md](./PLAN.md).
- [ ] **Phase 1 — Foundation and Database:** Environment config, cached MongoDB/Mongoose connection, `Post` and `Comment` models + Zod schemas, `create-indexes.ts`, `/api/health`, Vitest setup.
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
