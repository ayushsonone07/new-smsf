# Frontend UI Standards & Responsiveness Plan

> **Status update (3 Dec 2026):** the owner approved the fixes.
> - Phase 0 is done, plus the token, global-component and shell parts of Phases 1–3 and the first batch of Phase 4 screens.
> - Every change, with what was wrong and why, is in **`FRONTEND_UI_CHANGELOG.md`**.
> - What is still open is listed in §4 of that file.
>
> *(Original audit text below.)*
> Rule: **never delete working code.** We add global components and move screens onto them one by one.
> Old components and CSS are removed only after nothing uses them, and only after approval.

Scope: login page, admin dashboard, department head dashboard, department user dashboard and customer pages, on mobile (375px), tablet (768px) and desktop.

How this audit was done:

1. **Code review:** 4 read-only reviewers covered the foundation, the auth/customer pages, the admin area and the department portals. Line references are relative to `src/`.
2. **Live browser check:** every admin route, the Field Sales head portal and the user portal, run on the local stack at 375px and 768px. A script measured page horizontal overflow, font sizes used, tap targets under 32px and inputs under 16px.

---

## 1. Summary for developers (read this first)

| # | Root cause | What users see | Where |
|---|---|---|---|
| 1 | `html { font-size: 12px }` | Tailwind renders at **75% size**: `text-xs` = **9px**, `text-sm` = 10.5px, `h-8` = 24px, `p-4` = 12px. Admin pages measured **8.04–9.36px text** in the browser. It also ignores the user's browser font setting. | `index.css:237-240` |
| 2 | Same classes render at different sizes per area | Head/User portals use px-based CSS (12–13px text). Admin uses rem (8–9px). HRM switches the root to 14px. Together this makes 3 different "sizes" for the same app. | `index.css:238`, `head.css`, `modules/hrm/style.css:352` |
| 3 | No single brand colour | Primary is **orange** in the theme, **blue `#2459e0`** in the shells, **indigo `#4f46e5`** in `ui/Button`, `#2450b5` in the sidebar and `#2563eb` on Departments. Customer pages have 5 different primary-button styles. | `index.css:97,445,792`, `head.css:6-21`, `AdminTheme.css:8-20`, `HeadSidebar.css:8-16` |
| 4 | No design tokens for spacing, radius, shadow, z-index or type | 1,198 arbitrary `*-[Npx]` classes, 806 hex colours in classNames, 3,293 hex colours in CSS, 1,903 inline `style={{}}`, 25 different breakpoints and z-index values from 1 to 999999. | whole `src/` |
| 5 | Shared UI kit exists but is too thin, so nobody uses it | `<Button>` 33 uses vs **1,471 raw `<button>`**. `Modal` 21 files vs **47 hand-made overlays**. `DataTable` 9 vs **71 raw `<table>`**. `Badge` 1 use. `StatTile` 1 use. `sonner` is installed but never mounted. | `components/ui/*` |
| 6 | **Admin mobile menu never closes after navigation** (verified live) | On a phone, you tap "Customers", the page changes underneath, and the full-screen menu stays on top. | `components/layout/AdminLayout.tsx:49-51` does not pass `onNavigate` to `AdminSidebar` |
| 7 | Breakpoints disagree between JS and CSS | Admin: JS 900px vs CSS 768px. Head: 760 / 768 / 1024. Between those widths the drawer is open with no close button, or stays open after navigation. | `AdminLayout.tsx:22`, `HeadShell.tsx:78,121`, `head.css:912`, `HeadSidebar.css:779` |
| 8 | Tap targets and inputs too small for touch | Every page measured 1–15 tap targets under 32px. Most pages have inputs under 16px, so **iOS zooms in on focus**. | `.action-button` 30px, `.close-button` 24px, `.menu-button` 28px, `fieldSalesStyles.ts` buttons ~22px |
| 9 | Fixed `100vh` cards with no media queries | Departments, Plans, Services and SOP all copy `height: calc(100vh - 86px)`. On a phone the toolbar wraps into 3–4 rows and the table becomes a tiny inner scroll box. | `DepartmentManagementPage.css:70`, `PlanManagementPage.css:11`, `AdminServiceListCard.css:11`, `AdminTimelinesPage.css:20` |
| 10 | Customer dashboard broken on tablet/mobile | At 769–1024px a dim backdrop covers the page on load. On mobile the open drawer pushes the content 200px right. Inline `padding: '24px 32px'` plus grid minimums of 280–340px cause sideways scroll. | `CustomerDashboard.css:1557-1561,1605-1607`, customer views |
| 11 | **App-wide CSS leak** | `CustomerLoginPage.css:156-192` styles bare `input[type=text/email/password]` with no scope. Once that page has loaded, **every input in the app** changes margin, padding and focus colour. | `features/customers/pages/CustomerLoginPage.css` |
| 12 | Accessibility gaps | Focus outlines removed with `!important`. `text-slate-400` (2.6:1 contrast) used 497 times. 19 icon-only buttons have no `aria-label`. `ui/Modal` has no focus trap or scroll lock. The Head nav uses `<button>` instead of links, so a page can't be opened in a new tab. | `index.css:3258-3262`, `components/ui/Modal.tsx` |

### Live browser results (375px phone)

| Page | Smallest text | Tap targets < 32px | Inputs < 16px | Page sideways scroll |
|---|---|---|---|---|
| Login | OK | 0 | 2 | No |
| `/admin/overview` | **8.04px** | 8 | 0 | No |
| `/admin` (Departments) | **8.16px** | 13 | 1 | No (table scrolls inside) |
| `/admin/services` | 8.64px | 7 | 1 | No |
| `/admin/plans` | 8.4px | 11 | 3 | No |
| `/admin/customers` | 9.5px | 4 | 2 | No |
| `/manage-leads` | 9px | 12 (15 on tablet) | 2 | No |
| `/admin/field-sales` | 9px (×39) | 8 | 3 | No |
| `/manage-customers-payment` | 9px | 9 | 2 | No |
| `/admin/bulk-email` | 9px | 1 | **5** | No |
| `/admin/voice-campaigns` | 9px | 4 | 4 | No |
| `/field_sales-head` (dashboard) | 10px | 1 | 2 | Trend legend squeezed |
| `/field_sales-head/department-user` | OK | 13 | 2 | No |
| `/field_sales-head/customers` | OK | 10 | 2 | No |
| `/field_sales-head/field-tracking` | 9px | 15 | 3 | No |
| `/field_sales-user` (dashboard) | OK (12px+) | 0 | 0 | No |

Other things seen in the browser:

- The head dashboard header showed "02 Dec" while the server date was 3 Dec. Check whether "today" is computed in UTC instead of IST.
- The big empty 3D illustration takes about one full phone screen on the head and user dashboards.

---

## 2. The standard (design tokens): one source of truth in `index.css` `@theme`

**Migration-safe approach:** first make the tokens reproduce today's look exactly, then move to the new scale screen by screen. That way changing the root font size does not suddenly enlarge every page at once.

### 2.1 Typography
- **Font:** keep Jost Variable. Add `--font-sans: var(--app-font-family)` so `font-sans` stops falling back to the system font. Payment pages must stop hard-coding `font-['Jost']`.
- **Root:** replace `html { font-size: 12px }` with `html { font-size: 100% }` (16px, respects user settings). **Step 1** sets `--spacing: 3px` and px `--text-*` values, so nothing changes visually. **Step 2** moves to the scale below.
- **Scale (size / line-height):**

  | Token | Size / line-height |
  |---|---|
  | `--text-2xs` | 11 / 16 (min; badges only) |
  | `xs` | 12 / 16 |
  | `sm` | 13 / 18 (default body in tables) |
  | `base` | 14 / 20 (default body) |
  | `lg` | 16 / 24 |
  | `xl` | 18 / 26 |
  | `2xl` | 22 / 28 (page titles) |
  | `3xl` | 28 / 34 (hero numbers) |

- **Weights:** body 400, labels 500, headings 600–700. Today body is 600 everywhere (`index.css:179`), so nothing stands out.
- **Rules:**
  - **No text below 11px.**
  - **Inputs are 16px on screens under 640px**, so iOS doesn't zoom.

### 2.2 Colour
- **One brand colour:** blue `#2459e0` becomes `--primary`. Orange stays as `--accent` if wanted.
- Merge `--c-*` (head.css), `--a-*` (AdminTheme.css) and `--head-sidebar-*` into the HSL tokens. Keep the old variable names as aliases so nothing breaks.
- **Status tones:** `--success`, `--warning`, `--danger`, `--info`, each with a `-soft` background.
- `--muted-foreground` must reach at least 4.5:1 contrast (about `#64748b`). **Don't use `text-slate-400` for readable text.**

### 2.3 Spacing, radius, shadow
- **Spacing:** 4px grid. Page gutter is **16px** on phone, **20px** on tablet and **24px** on desktop.
- **Radius:** `--radius-sm` 6, `md` 8, `lg` 12, `xl` 16, `full`. This replaces 14 different radius values.
- **Shadows:** `--shadow-xs`, `sm`, `md` (cards), `lg` (popovers), `xl` (modals). This replaces 41 arbitrary shadows.

### 2.4 Layers (z-index)
| Token | Value |
|---|---|
| `--z-sticky` | 20 |
| `--z-topbar` | 30 |
| `--z-dropdown` | 40 |
| `--z-drawer-backdrop` / `--z-drawer` | 50 / 51 |
| `--z-modal-backdrop` / `--z-modal` | 60 / 61 |
| `--z-popover` | 70 |
| `--z-toast` | 80 |
| `--z-preloader` | 90 |

Today toasts sit at z-50, behind modals at 1300, and some modals use 9999.

### 2.5 Breakpoints
- **sm 640 · md 768 · lg 1024 · xl 1280** only.
- One `useBreakpoint()` hook (`matchMedia`) is shared by `AdminLayout` and `HeadShell`. Remove 760, 900 and 1100 and the other 20 one-off widths.
- Use `100dvh` instead of `100vh` (the mobile URL bar cuts off `100vh` content).

### 2.6 Touch and accessibility rules
- **Minimum tap area 40×40px.** An icon button can look 32px but needs a 40px hit area.
- Visible `:focus-visible` ring everywhere. Never use `outline: none` without a replacement.
- Every icon-only button has an `aria-label`. Every input has a `<label htmlFor>`.
- Navigation items are links (`<Link>`), not `<button onClick=navigate>`.

---

## 3. Global reusable components to create (new files, no existing code touched)

All of them go in `src/components/ui/`. Existing components are **extended in a backward-compatible way**: old props keep working.

| # | Component | New / extend | What it gives | What it will replace (later, one by one) |
|---|---|---|---|---|
| 1 | `Button` + `IconButton` | extend `ui/Button` | Variants primary, secondary, ghost, danger, link. Sizes sm 32, md 36, lg 44. `loading`, `leftIcon`, `fullWidth`. `IconButton` needs `aria-label` and has a 40px hit area. | 1,471 raw buttons, `.action-button`, `.menu-button`, `.close-button`, `fieldSalesStyles.ts btn*`, the 5 customer primary styles |
| 2 | `Field`, `Input`, `Select`, `Textarea` | extend (today they are bare passthroughs) | label + hint + error + `aria-describedby`, 16px on mobile, focus ring | `inputClass` strings, `.cdb-input`, `CustomerLoginPage.css` global input rules |
| 3 | `PasswordInput`, `OtpInput`, `PhoneInput` | new | Show/hide toggle with `aria-label`. `inputMode="numeric"` with `autoComplete="one-time-code"`. +91 prefix with `type="tel"`. | Login, CustomerLogin, ForgotPassword, RegisterBusiness, SalesProposal |
| 4 | `Modal` + `Drawer` | extend `ui/Modal` | Focus trap, scroll lock, `aria-labelledby`, sizes sm–full, **full-screen sheet under 640px**, `max-h-[90dvh]` with a scrolling body and sticky footer | 47 hand-made `fixed inset-0` overlays, HRM `dialog`, `EmployeeTimelineDrawer`, `.hnotify-drawer` (50vw) |
| 5 | `Toaster` | new (mount `sonner` once) | One toast system at `--z-toast` | Toasts in Config, Plans, Attendance, ServiceFlow, CustomerBilling, CustomerDetails, RegisterBusiness, HRM ToastProvider |
| 6 | `DataTable` | extend | Sticky header, density, `mobileLayout: 'scroll' \| 'cards'`, loading/empty/error slots, built-in pagination | 71 raw tables (Departments, Plans, Services, Help Support, Voice, Airtel, Field Sales…) |
| 7 | `Badge` | merge `Badge` + `Pill` | Tones neutral, info, success, warning, danger, brand. `statusToTone()` helper. | 43 hand-made badge helpers, `StatusBadge`, `getStatusBadgeClass` |
| 8 | `StatCard` + `StatGrid` | merge `StatTile` + `common/StatCard` | label, value, icon, tone, trend, loading. Responsive grid (1 → 2 → 4 columns). | 17 KPI card variants (DashboardStatCard, FieldSales KpiCard, HRM MetricCard…) |
| 9 | `SearchInput`, `FilterBar`, `ResponsiveTabs` | extend / new | Clear button, debounce. Toolbar that wraps on mobile. Tabs that scroll sideways or become a select on mobile. | 7 own search bars, `dept-/plan-/svc-/sop-` toolbars, Config's 12 tabs |
| 10 | `PageHeader` v2 + `PageShell` | extend | title, subtitle, breadcrumb, actions, icon. Responsive padding (16/20/24). No fixed height. | 5 header patterns, `min-h-screen p-6` wrappers, inline `padding: '24px 32px'` |
| 11 | `EmptyState` / `ErrorState` / `LoadingState` / `Skeleton` | extend | `action` and `size` props | `SectionEmpty`, `HelpCenterEmptyState`, plain `<p>` empty states, 6 different coloured spinners |
| 12 | `AppShell` (Sidebar + Topbar) | new, wraps the existing shells | One shell for Admin and Head: closes on navigation, scroll lock, desktop collapse, topbar that shrinks the profile chip to an avatar on phones | `AdminLayout` + `index.css:450-620,1716-1790`, `HeadShell` + `head.css:62-960`, duplicate rules in `AdminSidebar.css` / `HeadSidebar.css` |
| 13 | `AuthShell` / `ResultCard` | new | One branded centred card | Login, CustomerLogin, Payment success/failure, OnboardingConfirmation |
| 14 | `FormGrid` | new | 1 column under 640px, 2–3 columns from `sm:` | Inline `gridTemplateColumns` in CustomerDetails, VoiceSettings, Config tabs |

---

## 4. Findings by area: what the mistake is and what we will improve

### 4.1 Login & auth
**Login (`features/auth/pages/LoginPage.tsx`): Good, minor issues.**
- **Mistake:** inputs are `text-sm` (10.5px), so iOS zooms in on focus. **Fix:** `Input` at 16px on mobile.
- **Mistake:** the page says "Admin Portal / Secure Admin Access" (`:171,175`), but customers also log in here. **Fix:** use neutral copy.
- **Mistake:** `lg:h-dvh lg:overflow-hidden max-h-[800px]` (`:165,167`) clips the form on laptops with screens about 600px tall. **Fix:** `min-h-dvh` and let it scroll.
- **Mistake:** "Forgot password?" is a tiny text-xs button. **Fix:** 40px tap area.

**ForgotPasswordModal: Needs work.**
- **Mistakes:**
  - No `max-h` or scroll, so the verify step is cut off when the keyboard is open.
  - The OTP field has no `inputMode="numeric"` or `autoComplete="one-time-code"`.
  - No `autoComplete="new-password"`.
  - The eye toggles have no label.
  - No `role="dialog"` and no Escape key.
  - Three `autoFocus` attributes.
- **Fix:** move it onto `Modal`, `OtpInput` and `PasswordInput`.

**CustomerLoginPage: Needs work.**
- **Mistakes:**
  - The global input CSS leak (see §1 #11).
  - The eye icon never changes: `name={showPassword ? 'eye' : 'eye'}` (`:118`).
  - The password label is a `<span>`.
  - `/customers/login` duplicates `/login`.
- **Fix:** scope the CSS under `.customer-login`. That is safe: it only adds a parent selector.

**LoginModal: dead code.** Nothing imports it. Propose removing it **only after approval**.

### 4.2 Admin area
1. **Shell/sidebar: Broken on mobile.**
   - **Mistakes:**
     - The `onNavigate` prop is missing (§1 #6).
     - 900 vs 768 breakpoint.
     - No desktop collapse.
     - The topbar (menu + logo + "Admin Portal" + bell + full profile chip) does not shrink at 320–375px.
     - The menu button is 31px.
   - **Fix:** a one-line `onNavigate` fix (Phase 0), then `AppShell`.
2. **Departments / Plans / Services / Services & SOP: Broken on mobile.**
   - **Mistakes:**
     - The same `calc(100vh - 86px)` card is copied 4 times with **zero `@media` rules**.
     - Toolbar `min-width` of 260–280px overflows at 320px.
     - The 11-column table (~1100px) has no card view.
     - Row buttons are 26–30px.
     - `AdminServiceListCard.tsx` is 2,567 lines with 132 inline styles.
   - **Fix:** a `PageShell` + `FilterBar` + `DataTable` card mode. The unused `DepartmentFilters.tsx` and `DepartmentStats.tsx` already exist and can be wired in.
3. **Config: Needs work.**
   - **Mistakes:**
     - 12 tabs wrap into 6 rows.
     - Fixed 3-column forms.
     - 7 hand-made modals.
     - 6 differently coloured spinners.
     - An own toast.
   - **Fix:** `ResponsiveTabs`, `FormGrid`, `Modal`, `LoadingState`, `Toaster`.
4. **Voice campaigns: Broken on mobile.**
   - **Mistakes:**
     - The details modal has `overflow-hidden` with no max height, so content is cut off.
     - `VoiceSettingsModal` grid `'1fr 1fr 1fr 110px'` leaves about 50px per input on a phone.
   - **Fix:** `Modal` max-h with a scrolling body, plus `FormGrid`.
5. **Help & Support: Needs work.** 385 hard-coded hex colours and fixed-width search boxes. The ticket table scrolls but has no card view.
6. **Performance, Service Flows, Airtel: Needs work.** Each has its own header, wrapper and error banner, and they all use different accent colours.
7. **Overview: Good.** Responsive grids. The only issue is the 8–9px text from the root font size.
8. **Permissions, Approvals, Finance, Customers, Notification history: Good.** They use `PageHeader` and `LoadingState`.
9. **Field Sales (`/admin/field-sales`): Good, minor issues.**
   - **Mistakes:** own indigo button and input styles (`fieldSalesStyles.ts`) at 9–10.5px text and a 22px button height, and a `100vh` map.
   - **Fix:** move to `Button` and `Input` when those are ready. This is **our own new code**, so it can be migrated first as the example.

### 4.3 Department head & user portals

**Shell (`components/head/layout/HeadShell.tsx`, `styles/head.css`, `HeadSidebar.css`): Needs work, and has one real bug.**

**Mistake (functional bug):** the **impersonation exit strip never shows.**
- `HeadConsoleLayout.tsx:126` passes `impersonating`, and `HeadShell` declares it (`:38`) but never renders it.
- So an admin who opens a department as its head has no way back from inside the shell.
- **Fix (Phase 0):** render the strip.

**Mistake:** JS and CSS breakpoints disagree.
- JS auto-closes after navigation only at ≤760px and opens by default only above 1024px.
- CSS goes full-screen at ≤768px and overlay at ≤1024px.
- So on an iPad portrait (768px) or a 769–1024px tablet, the menu stays open after a tap.
- Rotating the device never re-syncs.

**Mistake:** two stylesheets fight over the same sidebar.
- `hside` is 195px, sticky, z-index 50. `head-sidebar-v2` is 200px, relative, z-index 60.
- Both use `!important`.
- It only works because `main.tsx` imports `App` before `index.css`. **Reordering those imports breaks the sidebar.**

Other shell problems:
- The topbar Refresh sends a `head:refresh` event that **nothing listens for**, so HelpCenter doesn't refresh.
- `--head-blue-dark` is used but never defined (`MeetingPage.css:164`, `DepartmentSopModal.css:172`).
- Three blues in `head.css` alone.
- Close button 28px, menu button 36px.
- The title gets *bigger* on smaller screens (15px desktop → 17px at ≤1024px).

**Pages, most impactful first:**

1. **AutowebisionCustomersPage: Broken on mobile.**
   - `min-width: 880px !important` (`AutowebisionCustomers.css:627`) overrides the inherited 768px card layout, so phones get an 880px table squeezed into card markup.
   - The CSS file has no media queries.
2. **ServiceFlow / History / Analytics / MemberFlow: Needs work.**
   - The same inline-styled table and Prev/Next pager is copied four times instead of using `ui/TablePagination`.
   - The tables have no card view on phones.
   - ServiceFlow's toast sits at z-index 9999, and its modal has no max-height.
   - History's tabs don't wrap, and its filter is a fixed 260px.
3. **Leads / SalesSummary / CustomerPayment: Needs work.**
   - The 3 top tabs neither wrap nor scroll, so they overflow at 320px.
   - The 900px table has no card view.
   - Buttons are about 28px.
   - 4 home-made dropdowns instead of `ui/Select`.
   - A different accent colour per tab: blue, emerald, indigo.
4. **Field Tracking (our new code): Needs work.**
   - The 15-column table only scrolls sideways.
   - The map is `calc(100vh-260px)` with scroll-wheel zoom, so on phones it traps page scrolling, and `100vh` is wrong on iOS.
   - A second h1 under the topbar title.
   - `FieldSalesUi.tsx` re-creates Avatar, KpiCard and Loading/Error/Empty, which already exist in `components/ui` and `head/shared`.
   - The drawers use `z-[1000]`.
5. **HelpCenter views: Needs work.**
   - The 2-panel grid needs at least 914px, so it overflows at about 1100–1140px wide with the sidebar open.
   - 117 hex colours in `AssignedTicketsView.tsx`.
   - DepartmentUsers view uses purple `#5146ef` as primary.
   - The Assigned view is the good example: it has a real mobile card version.
6. **Salary: Needs work.** A 1,120px table in a 58vh box, and modals without max-height.
7. **MyAirtelCalls: Needs work.** `p-6` on top of the shell padding makes about 36px gutters on phones, plus a second gradient h1.
8. **ManageServices: Needs work.** Hand-made modals.
9. **Recurring: Needs work.** Own width and font, plus inline spinners.
10. **Attendance: Needs work.** `max-w-7xl` without `mx-auto`, so it hugs the left edge, plus its own toast.
11. **Delivered / CustomFeature: Needs work.** No media queries, and the search is `min-width: 280px`.
12. **Head Dashboard: Good, minor issues.**
    - The team table sits in a 520px scroll box, so phones get a nested scroll.
    - `sticky` on the banner does nothing.
13. **User Dashboard: Good, but built with Tailwind** while the head dashboard uses `Dashboard.css`. Same screen, two systems.
14. **CustomersList, DepartmentUsers, Meetings, SOP: Good.** Real mobile card views. This is the pattern to generalise into `DataTable mobileLayout="cards"`. `CustomersList.css` is 4,472 lines, though.
15. **Probably unused: `UserPage`, `CustomerOnboardingPage`.** Nothing imports them. Remove them only with approval.

**Portal consistency numbers:**
- **Zero** uses of the theme token classes.
- 2,637 raw slate/blue/indigo classes.
- Five "primary" blues: `#2459e0` ×156, `#2563eb` ×120, `#1d4ed8` ×66, `#5146ef` ×26, `#4f46e5` ×11.
- 29 hand-made overlays vs 7 `ui/Modal`.
- `ui/EmptyState` used **nowhere**, against about 15 home-made empty states.
- 37 files with their own spinner.
- 5 inline toasts.
- 6 pages that add a second h1 under the topbar title.

Seen in the browser:
- The head/user dashboards read well on phone (12–13px text, px-based CSS). They look different from admin (8–9px) because of §1 #1/#2.
- The head trend legend ("Hourly today", "New customers", "Completed") is squeezed on a phone (`hdb-trend__legend`).
- The empty-state illustration takes up a whole screen on a phone.
- The Head nav items are `<button>`, not links.
- Head shell breakpoints disagree (760 / 768 / 1024). Between 761 and 768px the full-screen menu stays open after navigation.
- Two stylesheets size the same sidebar (`hside` 195px fixed vs `head-sidebar-v2` 200px relative), so on tablets the result depends on CSS import order.
- `head.css:41-46` sets `white-space: nowrap` on **every** button in `.hshell`, so long labels overflow under 400px.
- No scroll lock behind the drawer.
- The notification drawer is `50vw` (960px on a 1920px screen).

### 4.4 Customer pages
1. **Customer dashboard shell: Broken on tablet and mobile.**
   - **Mistakes:**
     - The tablet backdrop covers the page on load.
     - On mobile the open drawer pushes the content 200px right.
     - Inline `padding: '24px 32px'` that no media query can override.
     - Grid minimums of 280–340px cause sideways scroll.
     - The Help stats row is fixed at 3 columns.
     - The topbar shows internal copy to customers: "What the customer sees — updates live…" (`CustomerDashboardTopbar.tsx:31`).
     - A hard-coded `notificationCount={3}`.
     - `100vh` sidebar.
   - **Fix:** `CustomerPageShell` (CSS-class padding) plus responsive grids. Correct the backdrop rule to only apply while the drawer is an overlay.
2. **CustomerDetailsPage (2,428 lines, also the public shared form): Broken on mobile.**
   - **Mistakes:**
     - Inline `'1.6fr 1fr'` / `'1fr 1fr'` grids leave a field column about 130px wide on a phone.
     - Validation errors appear in a toast at the top of the card, and the page doesn't scroll to it, so tapping Save at the bottom seems to do nothing.
     - Labels have no `htmlFor`.
     - "Choose file" has no file input.
     - A 250-line `{false && ...}` block never renders.
   - **Fix:** `FormGrid`, `Field` with inline errors, and scroll to the first error. Split it into one component per step.
3. **RegisterBusinessPage (4,734 lines): Needs work.**
   - **Mistakes:**
     - On mobile the "N required fields left" hint is hidden (`hidden sm:block`) while Continue is disabled, so users don't know why.
     - `ChoiceCard` radios each get a unique `name` and fire `onSelect` twice.
     - No `type="tel"` or `autoComplete`.
     - The FeaturesPanel overlay has no backdrop.
     - The public success screen links to the staff-only page `/onboarding-head/customers`.
4. **SalesProposalPage: Needs work.** No label `htmlFor`, no `type="email"` / `type="tel"`, a fixed `h-[640px]` iframe that traps scrolling on a phone, and the logo is loaded from a remote domain.
5. **OnboardingConfirmation / Payment success / failure: Good, minor issues.**
   - `all: unset` removes the focus ring.
   - Long business names overflow.
   - The card shell is copied 3 times.
   - The payment pages have no CTA.
6. **`/confirmation` (design-preview page with dummy data) is on a public route.** It should not be public.

---

## 5. Rollout plan: each phase needs approval before it starts

| Phase | What | Touches existing code? | Risk |
|---|---|---|---|
| **0: Quick safe fixes** | (a) Pass `onNavigate` in `AdminLayout` so the mobile menu closes. (b) Render the missing impersonation exit strip in `HeadShell`. (c) Make HeadShell auto-close use the same 768/1024 breakpoints as its CSS. (d) Scope the `CustomerLoginPage.css` input rules under its page class. (e) Remove the internal copy from the customer topbar. (f) Add `aria-label` to icon-only buttons. (g) Field Tracking (our new code): map uses `dvh`, no scroll-wheel trap on touch, no second h1. | Yes, about 7 small edits | Very low |
| **1: Tokens** | Add tokens to `@theme` that **reproduce today's sizes exactly** (`--spacing: 3px`, px text sizes). Alias the old `--c-*`, `--a-*` and `--head-sidebar-*` variables. Add z-index and breakpoint tokens and `useBreakpoint()`. | Additive. Root font change is visually neutral by design. | Low |
| **2: Global components** | Build/extend the 14 components in §3 in `components/ui/`, with tests. Old props keep working. | New files; `ui/*` extended backward-compatibly | Low |
| **3: Shells** | `AppShell` used by `AdminLayout` and `HeadShell` (one breakpoint, close on navigation, scroll lock, desktop collapse, shrinking topbar). Head nav items become links. | Yes | Medium; test every portal |
| **4: Screens, one at a time** | Order: Field Sales (our own code, the reference) → Login/auth → Departments/Plans/Services/SOP → Customer dashboard + details → Config/Voice → Head/User dashboards → the rest. Each screen is its own PR with before/after screenshots at 375, 768 and 1280. | Yes, per screen | Medium per screen |
| **5: Switch to the real type scale** | Move from the "looks like today" values to the 16px-root scale (body 14px, minimum 11px). | Token values only | Visible change; review with the owner |
| **6: Cleanup** | Remove CSS and components that nothing uses any more: the dark-override block `index.css:3266-4413`, `App.css`, `LoginModal`, duplicate shell CSS, `CustomerDashboardPage.css`. | Deletions | **Only with explicit approval** |

### Rules for every PR from now on
1. No new hex colours, `*-[Npx]` values or inline `style={{}}` for layout. Use tokens and components.
2. Check every screen at **375px, 768px and 1280px** before review, with no page-level sideways scroll.
3. Text at least 11px, inputs 16px on mobile, tap targets at least 40px, a visible focus ring.
4. Use `Modal` / `Drawer` / `Toaster` / `DataTable` from `components/ui`. No new `fixed inset-0` overlays.
5. Every PR description says: **what was wrong, why it was wrong, and what changed.**
