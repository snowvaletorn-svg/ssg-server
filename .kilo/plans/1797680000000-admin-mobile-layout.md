# Plan: Mobile improvements for admin panel tabs

## Goal
Make each admin tab usable on mobile while reducing clutter. Member Overview switches to card-per-member on mobile; cooldown data (Energy & Cooldowns + Medical CD) is removed from the Admin Member Overview since it's already on the War page and via script. Other tabs stay scrollable tables with fixed mobile CSS.

## Current state (verified against code)
- 8 tabs: `views/dashboard.ejs:1412-1429` — member-overview, member-equipment, faction-loans, weapon-armor, medical-inventory, drug-inventory, utilities-inventory, weekly-snapshot
- Each tab renders via JS in `public/js/dashboard.js` inside `<div style="overflow-x:auto;">` tables
- Member Overview: `renderMemberOverview()` at `public/js/dashboard.js:3990-4208`, 13 columns (#, Name, Lvl, Position, Housing, Job, Energy & Cooldowns, Medical CD, Last Action, Battle Stats, Work Stats, API Key, remove)
- Duplicated cooldown data: "Energy & Cooldowns" column embeds drug + booster cooldowns (`dashboard.js:4096-4111`), plus separate "Medical CD" column (`dashboard.js:4113-4117`)
- Mobile CSS `@media (max-width: 768px)` at `public/css/dashboard.css:1121` forces `min-width:760px` tables but selectors are STALE/mismatched:
  - `#tab-members-overview` vs actual `#tab-member-overview`
  - `#admin-members-data` vs actual `#admin-overview-data`
  - `#tab-medical-items` vs actual `#tab-medical-inventory`
  - `#tab-drugs` vs actual `#tab-drug-inventory`
- No lint/typecheck scripts; only `npm test` (jest, service-layer only, no UI tests)

## Decisions
1. **Member Overview → card-per-member on mobile (<=768px)**. Desktop table kept but with cooldown columns removed (see #2). Cards stacked label/value rows; all remaining fields retained.
2. **Remove cooldowns from Admin Member Overview entirely** (desktop + mobile): drop the "Energy & Cooldowns" column and the "Medical CD" column. Data remains accessible on the War page (`/dashboard/war`) and via the admin script; removing reduces table width/card clutter.
3. **Other tabs stay horizontal-scroll tables on mobile**, but fix stale CSS selectors, reduce font/padding, add sticky first column (Member/Name) where useful, add scroll-hint.
4. **Fix mobile CSS selector mismatches** listed above.

## Files to change
- `public/css/dashboard.css` — mobile media query block (cards for member-overview; fixed selectors; tighter table padding; sticky member column; scroll hint)
- `public/js/dashboard.js` — `renderMemberOverview()`: remove cooldown columns/rows from both desktop table and mobile card branches; add mobile card rendering branch gated by `matchMedia`/container class
- `views/dashboard.ejs` — no change expected (container IDs already correct); verify only

## Validation
- Open `/dashboard/admin` on mobile viewport (DevTools device toolbar) and confirm each tab readable without horizontal scrolling
- Confirm Member Overview cards show all remaining fields (no cooldowns) and sort still works
- Confirm desktop Member Overview table no longer shows Energy & Cooldowns / Medical CD columns
- Confirm other tabs still scrollable and readable on mobile
- `npm test` (jest service tests) — unrelated to UI, run to confirm no regressions in shared helpers

## Open questions (none blocking)
None — decisions locked per user direction (cards + cooldowns removed from Admin).
