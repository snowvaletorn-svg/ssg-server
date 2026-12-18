# Navigation Refactor Plan: Landing Page + Top Menubar + Favorites

## Goal
Redesign dashboard navigation with three components:
1. **Landing page** (new default route `/dashboard`) - card grid of all sections
2. **Persistent top menubar** - quick navigation between sections
3. **Pin favorites** - users can pin frequently used sections
4. **My Day** becomes a regular section (not default landing)

## Current State
- **Default route**: `/dashboard` → shows My Day section first
- **Navigation**: Horizontal scrollbar sidebar (`.sidebar-nav` with `overflow-x: auto`)
- **Sections**: ~15-18 depending on role
- **Session**: Express session with `req.session.userId`, `req.session.user`

## Target Architecture

### 1. Routes (`server.js`)
| Route | Purpose |
|-------|---------|
| `GET /dashboard` | **NEW**: Landing page with section cards |
| `GET /dashboard/:section` | Section views (My Day, Profile, Torn, etc.) |
| `POST /api/user/favorites` | Save pinned sections (body: `{sectionId: string}`) |
| `DELETE /api/user/favorites/:sectionId` | Unpin section |
| `GET /api/user/favorites` | Get user's pinned sections |

### 2. Data Model
- Add `pinnedSections: [String]` to User model (array of section IDs like `my-day`, `torn`, `war`, etc.)
- Default: empty array
- Max: 6 pinned items (UI constraint)

### 3. UI Components

#### A. Landing Page (`/dashboard`)
- **Grid of cards** - one per accessible section
- **Card content**: Icon, title, short description, "Open" button
- **Pinned sections**: Appear at top with 📌 badge
- **Responsive**: 4-col desktop, 2-col tablet, 1-col mobile

#### B. Top Menubar (persistent on all section pages)
- **Left**: SSG logo + "Dashboard" link (goes to landing)
- **Center**: Pinned favorites as icon-only buttons (max 6, tooltip on hover)
- **Right**: Hamburger/menu button → dropdown with all sections grouped by category
- **Sticky**: `position: sticky; top: 0; z-index: 100`

#### C. Section Pages (`/dashboard/:section`)
- Same content as current sections
- Top menubar always visible
- URL changes: `#my-day` → `/dashboard/my-day`, etc.
- Deep linking works

### 4. Section Categories (for menu grouping)
```
Personal:     My Day, Profile, Personal Stats, Gym Gains
Faction:      Faction, War, OC Tracking
Tools:        Targets, Travel, Stocks, Competition, Bank Rates
Admin:        Admin (ownership/leadership only)
Scripts:      Scripts
Companies:    Companies (if accessible)
```

### 5. Migration Strategy
- **Phase 1**: Add routes, User model field, API endpoints
- **Phase 2**: Build landing page view + top menubar partial
- **Phase 3**: Convert section views to use new route pattern
- **Phase 4**: Update dashboard.js for new routing (hash → path)
- **Phase 5**: Add favorites pin/unpin UI

## Files to Modify/Create

### Backend
1. `server.js` - New routes, favorites API endpoints
2. `models/User.js` - Add `pinnedSections` field

### Frontend - Views
3. `views/dashboard.ejs` - **Replace** with landing page template
4. `views/partials/top-nav.ejs` - **New** persistent menubar partial
5. `views/partials/section-nav.ejs` - **New** dropdown menu content
6. `views/sections/*.ejs` - **New** individual section partials (extracted from current dashboard.ejs)

### Frontend - Styles
7. `public/css/dashboard.css` - Add landing grid, top-nav, dropdown, pinned styles
8. `public/css/landing.css` - **New** or merge into dashboard.css

### Frontend - Scripts
9. `public/js/dashboard.js` - Major refactor: path-based routing, favorites API, menubar logic
10. `public/js/landing.js` - **New** landing page interactions

## Key Technical Decisions

### Routing: Path-based vs Hash-based
- **Decision**: Path-based (`/dashboard/my-day`) for SEO, bookmarking, browser history
- **Implementation**: Express serves `dashboard.ejs` for all `/dashboard*` routes; client-side JS reads `window.location.pathname` to show correct section
- **Fallback**: Direct navigation to `/dashboard/war` works without JS (server renders full page)

### Favorites Storage
- **Server-side**: User document in MongoDB (persistent across devices)
- **Client-side**: Mirror in localStorage for instant UI feedback
- **Sync**: On login, fetch from server; on pin/unpin, optimistic update + server sync

### Menubar Dropdown
- **Trigger**: Click on "☰ Menu" button (right side)
- **Position**: Fixed dropdown anchored to button
- **Close**: Click outside, Escape key, or select item
- **Content**: Categorized list with section icons

## Validation Checklist
- [ ] Landing page loads at `/dashboard` with all accessible section cards
- [ ] Pinned sections appear at top with pin badge
- [ ] Top menubar visible on all section pages
- [ ] Pinned favorites show in menubar (icon + tooltip)
- [ ] Menu dropdown opens/closes correctly, shows all sections by category
- [ ] Clicking section navigates to `/dashboard/:section`
- [ ] Direct URL `/dashboard/war` loads correct section
- [ ] Pin/unpin persists across sessions (server + localStorage)
- [ ] Role-based visibility preserved in landing cards, menu, menubar
- [ ] My Day accessible as regular section (not default)
- [ ] No horizontal scrollbar anywhere
- [ ] Mobile responsive: landing grid stacks, menubar condenses

## Out of Scope
- Keyboard shortcuts for navigation
- Drag-to-reorder pinned items
- Section search in menu (filter as you type)
- Analytics on section usage
- Multi-language support

## Implementation Order
1. Backend: User model + favorites API + routes
2. Frontend: Top menubar partial + CSS
3. Frontend: Landing page view + CSS + JS
4. Frontend: Extract section partials from dashboard.ejs
5. Frontend: Refactor dashboard.js for path routing
6. Frontend: Favorites pin/unpin UI + API integration
7. Testing & polish