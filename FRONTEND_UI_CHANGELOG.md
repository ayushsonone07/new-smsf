# Frontend UI changelog: responsive and standards pass

This document is for the frontend developers. Each change says **what was wrong**, **why it was wrong**, and **what changed**.

- The full audit and plan are in `FRONTEND_UI_STANDARDS_PLAN.md`.
- **Nothing was deleted.** Old components, classes and props still work. Dead code was left in place.
- In the code, every change has a short `UI fix:` or `UI standard:` comment, so `grep -rn "UI fix\|UI standard" src` lists them all.

How it was checked:

- `tsc -b` passes.
- The app was rebuilt on the local Podman stack.
- Pages were checked in the browser at 375px (phone), 768px (tablet) and desktop as superadmin, Field Sales head and Field Sales user.

---

## 1. Foundation (affects the whole app)

### 1.1 Text was 75% of normal size → px type scale
- **What was wrong:** `index.css` sets `html { font-size: 12px }`. All Tailwind sizes are in rem, so `text-xs` was **9px** and `text-sm` was **10.5px**. Admin pages measured **8–9px text**. The HRM module sets the root to 14px, so the same class rendered at a different size on different routes.
- **Why it matters:** text under 11px is hard to read on any screen and unreadable on phones.
- **What changed:** the `@theme` block in `index.css` now defines the type scale in px:

  | Class | Size |
  |---|---|
  | `text-xs` | 12px |
  | `text-sm` | 13px |
  | `text-base` | 14px |
  | `text-lg` | 16px |
  | `text-xl` | 18px |
  | `text-2xl` | 22px |
  | `text-3xl` | 26px |
  | `text-4xl` | 30px |

  Spacing was **not** changed (`p-4`, `h-8` etc. keep their size), so layouts keep their dimensions. `html { font-size: 12px }` is left in place on purpose.
- **Rule for new code:** use `text-xs` … `text-2xl`. Don't write `text-[10px]`.

### 1.2 Minimum font size is 11px everywhere
- **What was wrong:** 594 font sizes below 11px across 105 files. Examples: CSS `font-size: 8.5px / 9px / 0.68rem`, Tailwind `text-[7px] / text-[9px] / text-[10px]`, and inline `fontSize: '0.75rem'`.
- **What changed:** a mechanical, value-only replacement:
  - px values below 11 became `11px`.
  - rem values that rendered below 11px became `max(<original>rem, 11px)`, which keeps the original where it is already large enough (e.g. inside HRM).
  - Tailwind `text-[<11px]` became `text-[11px]`.
  - Nothing else in those lines changed.

### 1.3 One CRM brand colour
- **What was wrong:**
  - The kit primary button (`.primary-button`) was **indigo #4f46e5**.
  - The head and admin shells use **blue #2459e0**, the sidebar uses #2450b5, and Departments uses #2563eb.
- **What changed:**
  - New tokens `--brand` / `--brand-hover` / `--brand-soft` (#2459e0), with Tailwind classes `bg-brand`, `text-brand`, `ring-brand`.
  - `.primary-button` now uses the brand blue.
  - The HRM module keeps its own orange `--primary`. That was not touched.

### 1.4 Layer order (z-index) tokens
- **What was wrong:** z-index values ranged from 1 to 999999. Toasts at z-50 rendered **behind** open modals (1300), and some drawers used 1000 or 9999.
- **What changed:** new `:root` tokens: `--z-sticky`, `--z-topbar`, `--z-dropdown`, `--z-drawer-backdrop`, `--z-drawer`, `--z-modal` (1300), `--z-popover`, `--z-toast` (1500). The Field Sales drawers and the new components use them.
- **Rule:** never write a raw z-index in new code. Use `var(--z-…)`.

### 1.5 One set of breakpoints, live in JS
- **What was wrong:** about 25 different widths in CSS. JS also disagreed with the CSS next to it: AdminLayout used 900 vs AdminSidebar.css 768, and HeadShell used 760 vs 768 vs 1024. JS read `window.innerWidth` once and never updated.
- **What changed:**
  - New `src/constants/breakpoints.ts` (640 / 768 / 1024 / 1280, plus each shell's overlay width).
  - New `src/hooks/useMediaQuery.ts`, which updates live on resize and rotate.

### 1.6 New global stylesheet `src/styles/ui-standards.css`
It is loaded from `main.tsx` after `index.css`. Each rule has a comment explaining it.

| Rule | Problem it fixes |
|---|---|
| Keyboard focus ring (`:focus-visible`) on buttons, links and tabs | 189 `focus:outline-none` made keyboard focus invisible. Mouse users see no change. |
| Inputs are 16px on phones | iOS Safari zooms the page in when an input under 16px gets focus, and doesn't zoom back. |
| 40px touch targets (`@media (pointer: coarse)`) | `.action-button` was 30px, `.close-button` ~24px, `.icon-button` ~26px and the head drawer toggle 28px. Mouse layouts are unchanged. |
| Admin topbar | The menu button was a 28px `☰` glyph, and the profile chip couldn't shrink. On phones it is now an avatar only, and the "Admin Portal" label hides below 380px. |
| Admin list pages (Departments, Plans, Services, SOP) | All four copied `height: calc(100vh - 86px)` with no media queries, and toolbars had 260–280px minimum widths. On phones the card now grows with its content and the toolbar wraps without overflowing. The four CSS files now use `100dvh`. |
| `body.ui-scroll-locked` | Used by Modal, Drawer and the head shell to stop the page scrolling behind an overlay. |

---

## 2. New and extended global components (`src/components/ui/`)

All existing props still work. Use these for new code and whenever you touch a screen.

| Component | What's new | Why |
|---|---|---|
| `Button` (extended) | `size` sm/md/lg (32/36/44px), `loading` (spinner + `aria-busy`), `leftIcon`/`rightIcon`, `fullWidth`, variants `ghost` and `link` | 1,471 raw `<button>`s with about 5 different "primary" styles |
| `IconButton` (new) | Required `label` (sets `aria-label` + tooltip), 36px, 40px on touch, tones default/danger/brand | 19 icon buttons had no label; most were 24–30px |
| `Field` + `FormGrid` (new) | Label linked with `htmlFor`, hint, inline error with `role="alert"`, auto `aria-invalid`/`aria-describedby`. `.ui-input` is the standard input. `FormGrid` is 1 column on phones and 2–3 from 640px. | Labels weren't linked to inputs, errors were only shown in toasts, and inputs were 34–46px tall depending on the page |
| `Modal` (extended) | Scroll lock, focus moves into the dialog and returns on close, Tab stays inside, `aria-labelledby`, `size="full"`, and a **bottom sheet on phones** (90dvh, scrolls) | The kit modal had none of these and was a 420px box on a 375px screen |
| `Drawer` (new) | Side panel: full width on phones, scroll lock, Escape/backdrop close, focus restore, standard layer | Every drawer was hand-made with its own z-index |
| `Toaster` / `notify` (new) | `sonner` (already installed) mounted once in `App.tsx`. Use `notify.success(...)` / `notify.error(...)`. | 8+ screens built their own toast in different corners, some behind modals |
| `Layout.tsx` (new) | `PageContainer` (16/20/24px gutter), `StatGrid` (2 columns on phones, then auto-fit), `ResponsiveTabs` (scrolls sideways on phones, `role="tab"`, arrow keys) | Pages invented their own wrappers, KPI grids and tab strips that wrapped into 3–6 rows on phones |

---

## 3. Bugs fixed

| # | Where | What was wrong | Fix |
|---|---|---|---|
| 1 | `components/layout/AdminLayout.tsx` | **Phone menu never closed after a tap.** `onNavigate` was never passed to `AdminSidebar`, so the full-screen menu stayed over the new page (verified in the browser). The open state was read once from `innerWidth`. | Passes `onNavigate={closeOnMobile}`, uses `useMediaQuery` with the shell's real 900px breakpoint, re-syncs on resize/rotate, and uses a lucide `Menu` icon instead of `☰` |
| 2 | `components/layout/AdminSidebar.css` | The close button was hidden on desktop **and** at 769–900px, where the sidebar is already an overlay, so there was no way to close or collapse it there | Always visible (32px, 40px on phones). On desktop it collapses the sidebar, and the topbar menu button re-opens it. |
| 3 | `components/head/layout/HeadShell.tsx` | **Impersonation exit strip never rendered.** `HeadConsoleLayout` passed `impersonating`, but `HeadShell` ignored it, so an admin viewing a department had no way back. | Renders the strip (styles already existed in `head.css .himp`). The exit button is 36px. |
| 4 | `HeadShell.tsx` | Auto-close after navigation only at ≤760px, while the CSS makes the sidebar an overlay at ≤1024px and full-screen at ≤768px. On iPad and tablets the menu stayed open after a tap. No scroll lock. | One breakpoint (1024), live re-sync, scroll lock while the drawer is open |
| 5 | `features/customers/pages/CustomerLoginPage.css` | **App-wide CSS leak.** Bare `input[type=text/email/password]` rules (no parent) restyled every input in the app once this page's CSS chunk had loaded. | Scoped to `.cust-auth-page` |
| 6 | `CustomerLoginPage.tsx` | The eye icon was `showPassword ? 'eye' : 'eye'` (never changed), and the password label was a `<span>` | Eye / EyeOff icons; a real `<label htmlFor>` |
| 7 | `components/customers-dashboard/CustomerDashboardTopbar.tsx` / `Layout.tsx` | Customers saw internal staff copy ("What the customer sees — updates live as your team works") and a fake "3" notification badge | Customer-facing subtitle; the default count is 0 and the hard-coded `3` was removed |
| 8 | `CustomerDashboard.css` | **Tablet (769–1024px):** a dimming backdrop covered the page on load and any tap collapsed the sidebar. **Phone:** the open drawer pushed the page 200px right. | Backdrop only at ≤768px. No push on phones. |
| 9 | Customer views (Apps, Billing, Services, Help & Support, AI Service) | Inline `padding: '24px 32px'` (no media query can override it), plus grid minimums of 280–340px, caused sideways scroll on phones | `.cdb-view` class (16/24/32px). Grids use `minmax(min(340px, 100%), 1fr)`. The Help stats row becomes 1 column on phones. |
| 10 | `CustomerDetailsPage.tsx` (also the public shared form) | Inline `'1.6fr 1fr'` / `'1fr 1fr'` grids left a ~130px field column on phones. Validation errors appeared at the top while Save is at the bottom, so on phones Save "did nothing". | `.cdb-form-grid` is 1 column under 720px. The error message scrolls into view, with `role="alert"`. |
| 11 | `features/auth/pages/LoginPage.tsx` | Locked to the window height on every laptop (`lg:h-dvh overflow-hidden`), which cut the form off on ~600px-tall screens. "Admin Portal / Secure Admin Access" copy, but customers log in here too. Tiny "Forgot password?" target. | Locks only when the window is ≥700px tall. Neutral copy. Bigger tap area. |
| 12 | `features/auth/components/ForgotPasswordModal.tsx` | No max-height (the OTP step was cut off with the keyboard open), no dialog role, no Escape, 32px close button, no OTP keypad or autofill, unlabeled eye toggles | Scrollable card capped at the screen height, `role="dialog"` + Escape, 40px close button, `inputMode="numeric"` + `autoComplete="one-time-code"`, `autoComplete="new-password"`, labeled 36px toggles |
| 13 | `features/customers/pages/RegisterBusinessPage.tsx` | "N required fields left" was `hidden sm:block`, so phone users didn't know why Continue was disabled. `ChoiceCard` radios had unique names (no real group) and fired `onSelect` twice. | Hint visible everywhere (`aria-live`). Optional `name` prop with real group names. Duplicate `onClick` removed. |
| 14 | `features/departments/head/pages/AutowebisionCustomers.css` | `min-width: 880px !important` overrode the shared mobile card layout | `min-width: 0` at ≤768px |
| 15 | `features/config/ConfigPage.tsx` | `flex-wrap` + `overflow-x-auto` together made 12 tabs wrap into about 6 rows on phones | One scrollable row on phones; wraps from 640px |
| 16 | `features/sales/pages/LeadsManagementPage.tsx` | The 3 main tabs neither wrapped nor scrolled, so they overflowed at 320px | `ui-scroll-x` |
| 17 | `components/head/dashboard/Dashboard.css` | The trend card legend squeezed letter-by-letter on phones (seen in the browser) | The header wraps; the legend goes under the title |
| 18 | `AttendancePage.tsx` | `max-w-7xl` without `mx-auto` (hugged the left edge), plus a flat 24px gutter on phones | Centred, 12/20/24px gutter |
| 19 | `MyAirtelCallsPage.tsx` | `p-6` on top of the shell padding gave ~36px phone gutters, and the participants table had `overflow-hidden` | Responsive padding; the table scrolls sideways |
| 20 | `HistoryPage.tsx` | The view switcher didn't wrap | `flexWrap: 'wrap'` |
| 21 | `SalaryManagementPage.tsx` (2 modals), `AdminVoiceCampaignPage.tsx`, `ServiceFlowPage.tsx` | Modals with `overflow: hidden` and no max-height cut content off on phones | Capped at `100dvh - 32px` and scrollable; overlay padding added |
| 22 | `SalesProposalPage.tsx` | A fixed 640px preview iframe trapped scrolling on phones | `65dvh` on phones, 640px from `lg` |
| 23 | Field Sales (our new code) | Own indigo buttons ~22px tall with 9px text. The map was `100vh` with scroll-wheel zoom (traps scrolling). A second `<h1>` under the topbar. Tabs wrapped into rows. Drawers at `z-[1000]` with no scroll lock. | Brand buttons 36px and inputs 40px; map `60dvh` on phones with no wheel-zoom on touch; h1 only on the admin page; `ResponsiveTabs` + `StatGrid`; drawer layer token, scroll lock and standard icon buttons |

| 24 | `features/departments/head/pages/DashboardPage.tsx` | **Fake numbers on every head dashboard.** "▲ 4.7%", "+45 this period" and "▲ 13.8%" were hard-coded strings shown next to real KPIs, even when the real value was 0. | Removed the fake trends. The sub-texts now come from real data (e.g. "x% of all customers"). |
| 25 | `components/head/dashboard/PerformanceOverview.tsx` | **Made-up people.** The widget was rendered with no props, so it showed five demo users (Abhishek Sahu, Mahima, …) and "237 total updates" to every department head | The dashboard now passes the real team (top 5 by customers assigned, real total). The demo list is kept only as an exported constant. Empty state when there's no activity. The bar scale no longer has a hard-coded floor of 70. |
| 26 | `components/head/dashboard/OnboardingTrend.tsx` | With small values the Y-axis read "1, 1, 1, 0, 0" (rounded quarter values), and labels were 10px faint grey | The axis max rounds up to a multiple of 4 so labels are distinct whole numbers. 11px labels at readable contrast. |

---

## 4. Not done yet (next PRs, in this order)

Each of these is listed in `FRONTEND_UI_STANDARDS_PLAN.md` §5 with file references.

1. **Move screens onto the new components:** about 47 hand-made modals → `Modal`, 71 raw tables → `DataTable` with a mobile card view, page-level toasts → `notify`, KPI cards → `StatGrid` + `StatCard`.
2. **`AppShell`:** merge the Admin and Head shells, and remove the duplicate `hside` / `head-sidebar-v2` CSS. Today it only works because of the CSS import order in `main.tsx`.
3. **Head nav items should be links (`<a>`), not buttons,** so pages can open in a new tab.
4. **Hex colour clean-up** (3,293 in CSS and 1,944 in TS/TSX) towards tokens, and replace `text-slate-400` body text, which fails contrast.
5. **Split the 2,500–4,700-line files:** `RegisterBusinessPage`, `CustomerDetailsPage`, `AdminServiceListCard`, `CustomersList.css`.
6. **Remove dead code (only with the owner's approval):**
   - `LoginModal.tsx`
   - `App.css`
   - `CustomerDashboardPage.css`
   - the `{false && …}` block in `CustomerDetailsPage`
   - `UserPage` and `CustomerOnboardingPage`
   - the `.dark` override block in `index.css`
7. **Security/product items found during the audit (need owner decisions):**
   - `/confirmation` is a public design-preview route with dummy data.
   - The public registration success screen links to the staff page `/onboarding-head/customers`.

## 5. Rules for every PR from now on
1. No new hex colours, `*-[Npx]` sizes or inline `style={{}}` for layout. Use tokens and the `components/ui` components.
2. Check at **375px, 768px and 1280px** before review. No page-level sideways scroll.
3. Text at least 11px (body 13–14px), inputs 16px on phones, tap targets at least 40px, a visible focus ring.
4. Use `Modal`, `Drawer`, `notify` and `DataTable`. No new `fixed inset-0` overlays and no raw z-index.
5. The PR description says **what was wrong, why, and what changed**, like this file.
