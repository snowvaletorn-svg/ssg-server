# ssg-server

## Project
- Torn SSG (server-side generation) dashboard/admin server.
- Stack: Node.js/Express, EJS views, MongoDB (via Mongoose).
- Main entry: `server.js` (Express app).
- Public assets: `public/css/dashboard.css`.
- Views: `views/*.ejs`.

## Resource constraints (hard limits for all future changes)
- Memory: must stay below 512 MB.
- CPU: must stay below 0.15 cores.
- Keep dependencies and bundle size minimal; avoid heavy libraries or large in-memory caches.

## Git
- Remote: `https://github.com/snowvaletorn-svg/ssg-server.git` (origin/main).
- Default branch: `main`.
- Do not commit secrets/keys to the repository.
- Before committing: inspect `git status`, `git diff`, `git log --oneline -10`; stage only intended files.

## Deployment
- Render: `/opt/render/project/src` is the deployed path.
- Push to `origin/main` triggers redeploy on Render.

## Recent changes / context
- Rolled back stock-advisor changes; local `main` reset to `87ef18d` ("Removed Pin Favorites button try#2") and force-pushed to GitHub.
- Removed `Pinned Favorites` block from `views/landing.ejs` (commit `2756600`) because `pinnedSections` is not passed by the `/dashboard` route and the Pin Favorites feature was removed.
- `/dashboard` route renders `views/landing.ejs` from `server.js` lines ~1386 and ~1438; `pinnedSections` is never passed to the template.

## Conventions
- Follow existing code style: 2-space indent, single quotes, semicolons.
- EJS templates use `<%= ... %>` for escaped output and `<% ... %>` for control flow.
- No comments in code unless asked.
- Keep responses concise; no conversational filler.

## Runtime
- Main entry: `server.js` (`node server.js` or `npm start`).
- Dev: `nodemon server.js` (`npm run dev`).
- Tests: `jest` (`npm test`).
- Port: `process.env.PORT || 3000` (server.js:172).
- `.env` exists locally for secrets (not committed). `.env.example` is the template.
- Required env: `PORT`, `SESSION_SECRET`, `NODE_ENV`, `MONGO_URI`, `KEY_ENCRYPTION_KEY`, `TORN_API_KEY`, `RESEND_API_KEY`.

## Directory structure
- `models/` — Mongoose models (User, StockObservation, Company, DailySnapshot, WeeklySnapshot, etc.)
- `services/` — business logic services (tornStockService, stockAnalysisService, warPayoutService, etc.)
- `views/*.ejs` — EJS templates (landing.ejs, dashboard.ejs, admin.ejs, etc.)
- `public/` — static assets (css/, js/, icons/, images/)
- `scripts/` — one-off scripts (encryptExistingKeys.js)
- `__tests__/` — Jest test files
- `.kilo/plans/` — Kilo plan documents
- `.env` — local secrets (gitignored)

## Notable context
- Discord is currently disabled due to a temporary IP ban (commented out in `.env.example`).
- `/dashboard` route renders `views/landing.ejs` from `server.js` lines ~1386 and ~1438; `pinnedSections` is never passed to the template.

