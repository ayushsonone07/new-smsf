# Branch `raj-issue-fix`: frontend

## What's inside (one commit per topic)
1. **Field Sales department + Lystloc field tracking UI.**
   - Map, overview, activity, live location, customers, contacts, employees.
   - Timeline drawer, routes for `/admin/field-sales` and the `field_sales-head` / `field_sales-user` portals.
   - New dependencies: `leaflet`, `react-leaflet`.
2. **UI standards and responsive pass** (details: `FRONTEND_UI_CHANGELOG.md`, plan: `FRONTEND_UI_STANDARDS_PLAN.md`).
   - px type scale, so text is no longer 75% size.
   - Minimum font size 11px.
   - Brand and z-index tokens, shared breakpoints and `useMediaQuery`.
   - Global components: `Button`, `IconButton`, `Field`, `Modal`, `Drawer`, `Toaster`/`notify`, `PageContainer`, `StatGrid`, `ResponsiveTabs`.
   - Mobile fixes on login, admin, head/user portals and customer pages.
   - Bug fixes: admin mobile menu didn't close; impersonation exit strip was missing; global CSS leak from customer login; fake dashboard numbers and demo users; chart axis.

## Verify
```bash
npm ci
npm run build          # tsc -b + vite build, expect no errors
npx vitest run         # expect 40 files / 317 tests passing (run on Linux/CI; Node 22.14 on Windows can't start vitest workers)
```
Check every changed screen at **375px, 768px and 1280px**.

## Deploy
Normal frontend deploy. It needs the backend from the same branch for Field Sales (`/api/field-sales/*`). Full order: `taskcrm-backend/RAJ_ISSUE_FIX.md`.

The design and real-data analytics review is shared separately as the **TaskCRM Developer Report** PDF. It names staff, so it is not kept in git.
