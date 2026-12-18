# Plan: Integrate Revive Auditor inline with cooldowns (no new column)

## Goal
Merge the Torn Revive Auditor into `public/js/ssg-pda-war-layout.user.js` so each member's revive setting (`Everyone` / `Friends & faction` / `No one` / `--`) appears as a badge **on the same line as the cooldowns** — inside the existing cooldowns cell on the info tab, and alongside the inline badges on the war tab. No new table header, no new column.

## Target file
`public/js/ssg-pda-war-layout.user.js` (single file; no new files)

## Context / constraints
- Plan mode: source-file edits are NOT permitted from this agent. This plan is the implementation artifact.
- Script matches `*://www.torn.com/factions.php*`; uses `GM_xmlhttpRequest`; state in `localStorage` under `pda_war_*` (`load`/`save` at lines 426-427).
- Page detection: `step=your` => `info`; `step=war` => `war`. Member id parsed from profile links `a[href*="profiles.php"]` via `XID=(\d+)`.
- Revive uses a *separate* Torn faction API key (`api.torn.com/v2/faction/members`), distinct from the SSG server token. Storage keys must not collide with `pda_war_*`.
- `@connect api.torn.com` must be added to the metadata block; `GM_xmlhttpRequest` already granted.
- `badge()` helper (line 390) and `memberId()` (line 492, hoisted) are available.
- No eslint/AGENTS.md; `npm test` is jest (server-side). Validation is manual.

## Design decision (resolved)
Revive renders **inline with cooldowns**, not as a new column:
- Add revive badge HTML inside `badgesFor(m)` (after the booster cooldown badge) for own-faction members only.
- On info tab: revive badge appears inside the existing `.ssg-cd-cell` cooldowns cell.
- On war tab: revive badge appears inline after the name with other badges.
- No header/cell injection functions (`ensureReviveHeader`/`renderReviveColumn` removed from plan).

## Exact implementation steps

### Step 1 — Metadata block (lines 18-21)
Add `@connect api.torn.com`:
```
// @grant GM_xmlhttpRequest
// @connect ssg-server.onrender.com
// @connect localhost
// @connect api.torn.com
// @run-at document-idle
```

### Step 2 — Module-level revive cache
Near `var state = {...}` (line 161), add:
```
var reviveCache = {};
```

### Step 3 — REVIVE module
Insert a `// ─── REVIVE AUDITOR ─────────────────────────` block after `badgesFor` (end of line 458) and before `// ─── RENDER` (line 460). Contents:
- `reviveLoad(key)` / `reviveSave(key, value)` wrappers over `localStorage` with `pda_war_revive_` prefix.
- `reviveLabel(setting)` -> `{label, color}`: Everyone `#44ff44`, Friends & faction `#f0a500` (label `Friends/Fac`), No one `#ff4444`, else `{label:'--', color:'#666'}`.
- `reviveBadge(m)` -> badge HTML using the existing `badge()` helper: reads `memberId(m)`, looks up `revive_cache[id]`, returns `badge('🏥 ' + label, color)` (or `--` when unknown).
- `injectReviveControls()` -> idempotent control bar (id `ssg-revive-controls`) above `.members-list` on the info tab: "Refresh Revive Data" button, "Set/Update Revive Key" link, cached-count status. Button calls `fetchReviveSettings()`; key link prompts, saves via `reviveSave`, refetches.
- `fetchReviveSettings()` -> reads `reviveLoad('api_key')`; if none, still shows control bar. Otherwise `GM_xmlhttpRequest` GET `https://api.torn.com/v2/faction/members?key=<key>`; on success parse `data.members` (array or object), build `reviveCache[id] = {name, revive_setting}`, `reviveSave('cache', ...)`, update status span + `log()`. On error update status + `log()`.
- Load cached data at module init: `reviveCache = JSON.parse(reviveLoad('cache') || '{}');`

### Step 4 — Wire revive badge into badgesFor(m)
In `badgesFor(m)` (line 448), for the own-faction branch, append `+ reviveBadge(m)` after the booster cooldown badge:
```
    return energyBadge(getEnergy(m), getEnergyMax(m)) +
        cooldownBadge('💊', getCd(m, 'drug')) +
        cooldownBadge('🏥', getCd(m, 'medical')) +
        cooldownBadge('🍺', getCd(m, 'booster')) +
        reviveBadge(m);
```
The non-own branch (`return statusBadge(...)`) is unchanged — no revive for other factions.

### Step 5 — Wire fetch into init()
In `init()` (line 698), after `startObserver();` and before `await fetchMembers();`, add:
```
        fetchReviveSettings();
```
Order:
```
        checkVersion();
        startObserver();
        window.addEventListener('hashchange', function () { render(); });
        fetchReviveSettings();
        await fetchMembers();
```

### Step 6 — No changes to render() / clearAll()
`render()` and `clearAll()` need no revive-specific changes: the badge is produced by `badgesFor(m)` on each render pass, and `clearAll()` only removes `.ssg-pda-badges`/`.ssg-cd-cell` (not revive data, which lives in `reviveCache`).

## Validation plan (manual)
1. Install modified userscript; open `https://www.torn.com/factions.php?step=your` (info tab).
2. Expected: no new `Revive` header; each member row's existing cooldowns cell ends with a revive badge (`🏥 Everyone` green / `🏥 Friends/Fac` orange / `🏥 No one` red / `🏥 --` gray).
3. Switch to war tab (`?step=war`) and back: revive badge still appears inline with cooldowns; no duplicate headers/cells; table layout unchanged.
4. Click "Set Revive Key" in the control bar, enter a valid Torn faction API key, refresh; expect cached/live revive data in badges.
5. Reload: cached revive data still displays until refreshed.
6. Confirm no console errors and existing cooldown/status badges unchanged.

## Risks / open notes
- Revive API key is separate from the SSG server token; column shows `--` until a key is set via the control bar (no auto-prompt, to avoid intrusiveness).
- `@connect api.torn.com` required or the cross-origin request fails in strict managers.
- DOM assumption: `.members-list` exists above the table for the control bar; if absent, `injectReviveControls()` no-ops gracefully but badges still render from cache/API.
- Torn API v2 `faction/members` shape (`data.members` array or object) handled both ways.
