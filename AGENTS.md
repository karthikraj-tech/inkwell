# Inkwell rules

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Stack (do not change without asking me)

- Next.js 16 App Router, TypeScript (strict), Tailwind CSS, code in src/
- REST API: Route Handlers in src/app/api. All data changes go through these APIs, not Server Actions.
- MongoDB Atlas with Mongoose. Do not use Prisma or any SQL database.
- Auth: Better Auth with its official MongoDB adapter. Do not write custom password or session code.
- Zod for validation, react-markdown for posts, Vitest for tests
- Read the docs for the installed versions before using an API. In Next.js 16, middleware is called proxy.

## Database

- Use one cached connection, shared by Mongoose and Better Auth. Keep the MongoDB driver versions compatible. Use the Node.js runtime, not Edge.
- Pass the MongoDB client to the Better Auth adapter so it can use transactions.
- Better Auth owns the user, session, account and verification collections. Do not write to them through a second model, except the role change in the make-admin script.
- There are no foreign keys. Check that referenced records exist, and delete related data in a transaction.
- Create indexes with a script that is safe to run again. Never drop indexes or data automatically.

## Security

- Never hardcode, print, log or commit secrets. Never ask me to paste secrets into chat.
- Keep .env* ignored by Git, except .env.example, which has placeholders only.
- Check login, role and ownership on the server in every protected API and server-rendered page. A proxy redirect or hidden button is not security.
- Registration always creates a USER. No request can set or change its own role.
- The author ID always comes from the session, never from the request body.
- Cookie-authenticated POST, PUT, PATCH and DELETE requests must reject a missing or untrusted Origin.
- Validate every input with strict Zod schemas and accept only listed fields. Validate ObjectIds. Never pass request objects into a database query or update, to prevent NoSQL injection.
- Never return password hashes, emails of other users, or stack traces.
- Drafts and hidden content must never appear in public pages, search, feeds or APIs.
- Never enable raw HTML in Markdown. Do not use dangerouslySetInnerHTML for user content. Allow only safe link and image URLs.

## Working style

- Build only the phase I ask for. Do not start the next one.
- I am a student with basic Python and Java. Explain TypeScript, MongoDB and new ideas in simple English.
- After each phase: run tests, lint, type check and build. Fix errors, update docs/PROGRESS.md, then list changed files and how I can test them.
- Tests use a temporary in-memory replica set, or only TEST_MONGODB_URI. A test database name must end in _test. Stop if it could be a development or production database.
- Never claim something works unless you ran it. Never delete or weaken a test to make it pass.
- Do not run git push. I will push myself.
- Deploy to Vercel only in Phase 8. Do not add deployment changes before that.
