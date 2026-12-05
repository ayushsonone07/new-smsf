# UI redesign (branch `ui-redesign`)

Implements the updated design file **TaskCRM UI.html**. The screens and their features stay the same: this changes the look, the shell (sidebar and top bar) and the admin overview.

## What changed

| Area | Change | Files |
|---|---|---|
| Font | Jost → **Geist** (numbers in **Geist Mono**). Body weight 600 → 400, labels 500, headings 600. Jost is still loaded for the HRM module. | `package.json` (`@fontsource-variable/geist`, `geist-mono`), `src/main.tsx`, `src/index.css` |
| Colours | The design uses five tones only: brand blue `#2563eb`, light blue `#60a5fa` (pending), cyan `#0e7490` (done), indigo `#4338ca` (delayed / error), blue-greys. The Tailwind scales are re-pointed in `@theme`, so every existing class follows: green/emerald/teal → cyan, amber/yellow/orange → light blue, purple/violet/pink/sky → blue, slate/gray → design greys. Hard-coded hex colours in CSS/TSX were mapped the same way (only the value changed, no layout). `src/modules/hrm` keeps its own theme; Google logo colours are unchanged. **Errors stay red:** the `red`/`rose` scales and `--danger`/`--rose` tokens keep real red (the design used indigo), so error messages, delete warnings and failed states read as red. | `src/index.css` and ~120 CSS/TSX files (colour values only) |
| Theme tokens | `:root` tokens (`--background`, `--border`, `--success`, `--danger`, `--brand` …) set to the design values. `--primary` stays orange for HRM. | `src/index.css` |
| Sidebar (admin + department) | 244px wide, icon tiles (blue tile on the active page), design spacing and section labels. Admin sidebar gets a **Management** section (Department Performance, Service Flows, Approvals, Sales Summary, Salary Management, Airtel Service, Configuration, Routes & Columns). These pages were only in the profile menu before; they are still there too. Help & Support gains **All Tickets** and **Analytics**. Department menus get proper icons where the "?" fallback showed. | `src/components/layout/adminNav.ts` (new, nav data), `AdminSidebar.tsx`, `head/layout/HeadSidebar.tsx`, `src/styles/design-shell.css` (new) |
| Top bar | Portal name + current page title, **Jump to a page…** search (click or Ctrl/⌘ + K, arrow keys, Enter), bell. The profile chip is no longer repeated in the admin top bar; the account card is in the sidebar footer. | `src/components/layout/JumpToPage.tsx` (new), `AdminLayout.tsx`, `head/layout/HeadTopbar.tsx`, `HeadShell.tsx` |
| Admin overview | Light hero with a flowing blue border, date range as chips (7 days / 30 days / Quarter / 12 months), KPI tiles with icon tiles and mono numbers, new **Service status** donut (from the existing totals) next to **Where delays are**, department badges in the two design tones. | `src/components/departments/AdminOverview.tsx`, `AdminOverview.css` |
| Department dashboards (head + user) | Laid out like the design screens: banner with period chips (Today / 3 days / This month / Custom — the periods the backend accepts), six KPI tiles in one row (the 3D picture is gone), arc gauge for target achievement, chart cards with title over subtitle. The top bar (portal + page, jump search, bell) now also shows on the dashboard. | `components/head/dashboard/DashboardHeader.tsx`, `DashboardStatCards.tsx`, `TeamTargetAchievement.tsx`, `head/layout/HeadShell.tsx`, `src/styles/design-shell.css` |
| Department pages (every portal) | Each page opens with the design's page header: icon tile, page name, one-line description. The top bar reads "<Department> head / <Page>" (or "user"). Menus per department still come from the backend feature permissions, so each department keeps its own flow (Onboarding, Sales, Google, Field Sales head/user …). Internal backend descriptions ("Dynamic route (…)") are replaced by the design's line. | `head/layout/HeadShell.tsx`, `HeadTopbar.tsx`, `headMenuIcons.ts` (new: icons + descriptions), `features/departments/head/pages/HeadConsoleLayout.tsx` |
| Customer List | Four KPI tiles (All customers, Pending, In progress, Completed with completion %) from the same counts as the status tabs; clicking a tile opens its tab. | `components/head/customers-list/CustomersListFilters.tsx` |
| Manage Leads | Pending status pill now uses the pending tone (it showed the "done" colour because the base pill CSS overrode the Tailwind classes). | `features/sales/pages/LeadsManagementPage.tsx` |
| Field Tracking (department portal) | Removed the intro line that repeated the new page header. Admin page unchanged. | `features/field-sales/pages/FieldTrackingPage.tsx` |
| Login | Rebuilt from the second design file (**TaskCRM UI (1).html**): one glass card on a sky background (`public/login-clouds.jpg`), mascot whose eyes follow the pointer and whose hands cover its eyes while the password is typed (shakes on a wrong password), MBG logo, "Sign in with email", inputs with icons, "Your role is detected automatically", **Get Started**, then "New business?" → **Register your business** (`/register-business`). Same sign-in logic and field ids; after sign-in each login still lands on its own home: admin → `/admin`, department head → `/<dept>-head`, user → `/<dept>-user`. | `features/auth/pages/LoginPage.tsx`, `LoginPage.css` (new), `features/auth/components/LoginMascot.tsx` (new), `public/login-clouds.jpg` (new) |
| Registration | Design top bar (MBG logo, divider, "Register your business / New customer · no login needed", pill buttons: HRM Login, **Sign in**), sky page background, business details in three columns on wide screens. Fields, steps, OTP and payment logic unchanged. | `features/customers/pages/RegisterBusinessPage.tsx` |
| Admin menu | **Service List** is no longer a separate menu item: it is the first tab of **Services & SOP** (both pages now show the same Service List / SOP & timeline tabs). **Payments** is no longer a separate item: it is the **Customer Payments** tab of **Leads** (same screen). The old URLs still work and highlight the right item. "Services & SOP" no longer lights up on the Service Flows page. | `components/layout/adminNav.ts`, `features/departments/pages/ServicesListPage.tsx`, `AdminTimelinesPage.tsx` |
| Shared tabs | New `PageTabs` component (design tab row: brand-blue active tab, Geist 500, scrolls on small screens), used by Leads and Services & SOP. Use it for any page with section tabs. | `components/ui/PageTabs.tsx` (new), `src/styles/design-shell.css` (`.ptabs`) |
| Fonts | Every page on Geist: the last pages hard-set to Jost (payment success/failure, recurring dashboard, user form modal) now use the app font; code/IDs use Geist Mono instead of the system monospace. `font-bold` / `font-extrabold` / `font-black` resolve to the design weights (600 / 700 / 700). | `src/index.css`, payment pages, `styles/head.css`, help-center / route CSS, a few inline styles |
| Errors in red | Error messages, delete buttons, reject/fail states are real red again (the first design pass had made them indigo): CSS rules named for delete / danger / error / reject / fail / invalid / remove. | 24 CSS files (colour values only) |
| Old tab after a deploy | A tab opened before a new build used to fail with "Failed to fetch dynamically imported module". The app now reloads once to pick up the new build. | `src/app/staleChunkReload.ts` (new), `src/app/router.tsx`, `src/main.tsx` | `features/auth/pages/LoginPage.tsx`, `components/ForgotPasswordModal.tsx` |
| Tests | Three test files asserted the old colour classes; their expected values were mapped the same way. | `*.test.ts` (colour strings only) |

## Developer bug list (4 Dec 2026)

| # | Bug | Fix | Files |
|---|-----|-----|-------|
| 1 | Customer detail drawer did not scroll and sat under the top bar | The drawer renders into `<body>` (portal) and scrolls on its own; the page behind stays put. | `components/head/customers-list/CustomersListModal.tsx`, `CustomersList.css` |
| 2 | Department page opened by an admin sent the admin email in the `username` header (calls failed) | An admin who opens `/{dept}-head/...` with their own login is switched to that department head in the same tab (admin parked; **Exit to admin** brings it back with a full reload). "Login as" in a new tab now starts with clean storage, so nothing of the admin's carries over. | `features/departments/head/hooks/useAdminPortalSwitch.ts` (new), `HeadConsoleLayout.tsx`, `app/auth/session.ts` |
| 3 | Close and download buttons overlapped on phones | The drawer header keeps room for the × button. | `CustomersList.css` |
| 4 | State → City showed only a few cities | City list = the state's major cities, then every district/town of the state (all 36 states and UTs). Bundled list, no API key, no outside call. Government APIs (data.gov.in) need a registered key; the open `country-state-city` package is GPL-3.0, so it was not used. | `constants/indiaDistricts.ts` (new), `constants/indianStateCities.ts`, `CustomerDetailsPage.tsx` (4 UTs added to the state list) |
| 5 | Department User buttons wrapped | Export, Department Learning, Bulk Assign, Add User stay in one row (scrolls sideways on a narrow phone). | `features/departments/head/pages/DepartmentUsersPage.tsx` |
| 6 | Head's profile-menu config pages showed admin data / admin phone | Service Flows, Plan Management and Department Performance show only the head's own department (no "All departments" picker for heads); the phone is the logged-in account's own. For a head these pages also open in the head's own layout (department menu, "<Dept> head / <Page>" title) instead of the admin portal; the short URLs (`/plans`, `/service-flows`, `/department-performance`) send a head to the `/admin/...` URL. Admins see them as before. | `app/router.tsx` (`AuthedShell`), `HeadConsoleLayout.tsx` (`pageTitle` / `pageDescription`), `common/ProfileMenu.tsx`, `app/auth/departmentScope.ts` (new), `ServiceFlowsDirectoryPage.tsx`, `PlanManagementPage.tsx`, `DepartmentPerformancePage.tsx`, `app/auth/session.ts` |
| 7 | Customer portal: remove My Services, Billing, Apps; AI Service "Coming Soon" | Menu items hidden and their portal URLs go back to the dashboard (pages kept in code). AI Service shows **Coming Soon** (the AI tools view is kept). Public `/customer-billing` links are unchanged. | `CustomerDashboardSidebar.tsx`, `app/router.tsx`, `features/customers/pages/CustomerAiServicePage.tsx` |
| 8 | Email / Additional Number editable by customers | For customers: Additional Number is locked; Email is locked once saved (stays open only while empty, because it is required). Staff can still edit both. | `components/customers-dashboard/CustomerDetailsPage.tsx` |

## Recurring: Renewals dashboard (4 Dec 2026, branch `recurring-renewals`)

New **Renewals** tab on the Recurring dashboard, next to **Dues & follow-ups** (shared `PageTabs`). Read-only; CRM data only (no outside sheet or payment gateway).

| Part | What it shows |
|------|---------------|
| Filters | Group by **Renewal date** (`customers.serviceExpiration`) or **Onboarding date** (`customers.createdAt`), From / To (default: this year; **All dates** clears them), Package, Payment (Fully paid / Partly paid / Not paid / No amount), Month. |
| Tiles | Clients, Amount paid, To be taken (`amount_pending`), Renewal value (paid + to be taken). Shared `StatTileRow`. |
| Chart | Stacked monthly bars by package (top 6 packages, the rest as "Other packages"); **Show** switches between clients, value, paid, to be taken. Click a bar to filter that month. recharts. |
| Tables | Month by month, Package-wise (with share of value), Date-wise (paged), Client details (search, paged, payment badge). Click a month / package / date to filter. Shared `DataTable`, `TablePagination`, `SearchInput`, `Select`. |

- Package = the customer's plan names (`customers.plans` → `plan_types.plan_name`) joined with " + "; "No package" when none.
- Amounts are the text fields on the customer, parsed the same way as the Dues tab; text that is not a number counts as 0 in totals and shows "—".
- Customers without a renewal date are left out when grouping by renewal date (local copy: 107 of 110); every customer has an onboarding date.
- Who can see it: Recurring department head / users / sub-users and admins (an admin opening `/recurring-head/...` is switched to the head as before).
- Backend (taskcrm-backend, same branch name): `GET /api/recurring/renewals?groupBy=RENEWAL|ONBOARDING&from=yyyy-MM-dd&to=yyyy-MM-dd` (both dates included, optional). One native query, up to 20000 rows; the page groups on the client. Files: `controller/RenewalController.java`, `services/RenewalDashboardService.java`, `dto/RenewalRowView.java`, `response/RenewalRowResponse.java`, `CustomersEntityRepository.findRenewalRows`, test `RenewalDashboardServiceTest`.
- Frontend files: `api/recurring.api.ts` (`getRenewals`), `features/departments/head/components/recurring/RenewalsPanel.tsx` (new), `renewalsData.ts` (new, grouping helpers) + `renewalsData.test.ts`, `pages/RecurringDashboardPage.tsx` (tabs).
- Not included: the design's "Payments check" section (needs payment-gateway data the CRM does not store per renewal).

## Developer change list (5 Dec 2026, from the PDF review)

Before changing anything, the routes, layouts, shared components and roles were listed (summary at the end of this section). Fixes are made in shared code wherever one exists.

| # | Reported | Cause | Fix | Where |
|---|---|---|---|---|
| 1 | Modals (Service Tags, Service Flow, Choose Package) and toasts show at the bottom of the page after scrolling | The page wrapper's entrance animation kept its last frame (`animation-fill-mode: both`). A kept `transform` makes the wrapper the box that every `position: fixed` child is placed in, so "centred" meant centred on the whole scroll height | Fill mode `backwards` on `.page-content` / `.hbody`, `.hpage-head`, `.hnav__sub`. Every fixed modal, menu and toast is placed on the screen again (about 50 overlays, no per-modal change) | `styles/design-shell.css` |
| 2 | Extra hamburger icon | Admin: the header button stayed visible while the sidebar (with its own close button) was open. Head: the header toggle showed on desktop next to the sidebar's own toggle | Header menu button hidden when the admin sidebar is open, and on desktop (≥1025px) in the head shell | `styles/design-shell.css` |
| 3 | No success toast after saving; "doing / done / failed" feedback | Pages had their own toast boxes or `alert()` | Customer list: remark save, status change and assign show **loading → success / failed** in the app toaster. Department users, Automation/Website and Custom feature pages send their messages to the same toaster. `alert()` replaced by toasts on the customer list and department users pages. New helper `showToast` | `components/ui/showToast.ts` (+ test), `CustomerListPage`, `DepartmentUsersPage`, `AutowebisionCustomersPage`, `CustomFeaturePage` |
| 4 | Created / Updated / Expiration show `2026-11-12T11:46:28` | Raw API text printed | Shared `utils/displayDate.ts` (`formatIfDate`, + test). Used by the drawer's detail grids (recurring summary, profile), drawer header, list row date, payment info | `utils/displayDate.ts`, `CustomersListModal`, `CustomersList`, `RegisterBusinessPage` |
| 5 | Pale status colours | All statuses were light blue / teal | Pending = yellow, In progress = blue, Completed = green; `--success` / `--warning` tokens and `Pill` success / warning tones; "Draft sent" green | `index.css`, `CustomersList.css`, `AutowebisionCustomers.css` |
| 6 | Profile menu cramped | Drawn inside the 195px sidebar, which clips its content; list capped at 190px | Drawn in a portal: 320px wide, above the account row on desktop, centred on phones; roomier rows (shared `ProfileMenu` styles) | `HeadSidebar.tsx`, `index.css` |
| 7 | Empty box above the custom date range (dashboard) | The calendar's wrapper drew its own white card | Wrapper made transparent; the calendar opens right under the chips | `styles/design-shell.css` |
| 8 | Services shows "—/— summary unavailable" | Customers with no department services (e.g. created in 2025) | Shows `0` / "no department services" (and "…" while loading) | `CustomersListModal.tsx` |
| 9 | Long names overflow | Assignee pills sized wider than their column; owner line in phone cards | Pills capped at 150px with "…"; owner line ends in "…" inside the card | `AutowebisionCustomersPage.tsx`, `CustomersList.css` |
| 10 | Counts do not match the list | Tab counts were memoised without `activeTab` / the list total, so they stayed stale after switching tabs | Dependencies fixed; the open tab shows the list's own total | `CustomerListPage.tsx` |
| 11 | "Completed between" not working (onboarding) | The page never passed the range to the API | The onboarding list now sends `completionStartDate` / `completionEndDate`. The box is shown only where the API accepts it (onboarding, Automation / Website). Backend fixed locally (see below) | `CustomerListPage.tsx`, `CustomersListFilters.tsx` |
| 12 | Customer list (Automation / Website) shows empty rows on phones | Phone cards show only cells labelled `Business` / `Status`; this table had no labels | Cells labelled like the main list. Loading rows also get the card look | `AutowebisionCustomersPage.tsx`, `CustomersList.css` |
| 13 | Department 1 / Department 2 / AUTOWEBSION tabs not responsive | Fixed-width text tabs | On phones: icon + count, full name in tooltip / screen-reader label, tabs share the row | `DepartmentUsersPage.tsx` |
| 14 | Date viewer looks default; width like the dropdown | Native inputs | Analytics uses the shared range picker (presets + calendar) sized like the user dropdown. Shared picker opens centred on phones (it ran off the left edge). Native date fields get a light base-layer polish | `AnalyticsPage.tsx`, `MeetingPage.css`, `CustomersList.css`, `index.css` |
| 15 | "This confirmation link belongs to another customer" after acknowledgement | The backend loads the signed-in account by e-mail and checks staff accounts first. When a customer's e-mail is also a staff/admin e-mail, the link's token was made for (and read back as) the staff account, so the customer check failed. (An expired link gives a 401 "Invalid or expired JWT token", not this message.) | Page retries once with the customer's current login; otherwise asks them to log in and open the link again (no more "another customer"). Backend fixed locally (see below) | `OnboardingConfirmationPage.tsx` |
| 16 | Calendly link field in Add Department User | — | Came with `main` (merged): shown when creating a Sales department user | `UserFormModal.tsx` |
| 17 | Bulk email "Could not send the verification email" (BAD_GATEWAY) | Backend could not send the e-mail (mail service). Locally all mail is switched off, so this is expected there | Not a frontend bug; check the mail settings on the server if it happens live | — |

### Completion report

**Shared components and styles updated:** page wrapper animation (`design-shell.css`), header menu buttons, `ProfileMenu` styles, `Pill` tones and status tokens, `DateRangePicker` (phone placement), customer-list phone cards and skeleton, `CustomersListFilters` (completed range), new `utils/displayDate.ts`, new `components/ui/showToast.ts`.

**Pages reviewed in the browser** (local stack, admin "viewing as" each head; desktop 1280×800 and phone 375×812):
- **Onboarding head:** dashboard (custom range), customer list (counts, statuses, filters, drawer: header date, services, recurring dates), department users (Add user modal centred).
- **Automation head:** customer list (phone cards, statuses), department users (tabs, phone sidebar, profile menu).
- **SEO head:** analytics (range picker, desktop and phone).

**Not audited** (not opened in this pass):
- Customer portal pages, which need a customer login. Local data is a copy of real customers, so no customer account was used.
- Sales / leads pages, Help Center views, HRM module, Config tabs, Billing, Field sales.

The modal / toast fix (1) is global, so it also applies to those screens, but they were not checked one by one.

**Functional bugs found and fixed:**
- Stale tab counts (10).
- Completed filter not sent (11).
- Phone rows empty on Automation / Website (12).
- Misleading confirmation error (15).

**Tests / build:**
- `npx tsc -p tsconfig.app.json --noEmit` ✔
- `npx vite build` ✔
- `npx vitest run` ✔ 329/329, including new tests for `displayDate` and `showToast`.
- ESLint on the changed files: no new findings. One finding fixed (the missing count dependencies). The remaining findings in those files were there before.

**Backend fixes (taskcrm-backend, branch `recurring-renewals`, local only, not committed or pushed):**
- **Completed between (onboarding):** `CustomersEntityRepository.findOnboardingCustomersForUser` and `countOnboardingCustomersByStatus` now filter on `c.onBoardedCompletionTime` between `completionStartDate` and `completionEndDate`; `AuthenticationService` passes them. The old 9-argument call (Pabbly, scheduler) still works. Checked locally: Nov 1–5 returns 38, Nov 10–12 returns 27, both equal to the count by completion day.
- **Acknowledgement links:** the link token is now always made for the customer record (`SmtpConfigService.loadCustomerUserDetails`, `CustomerService.getOnboardingLink`), never for a staff account with the same e-mail. Links already sent still work: `ConfirmationService.confirmedByOwner` also accepts a server-signed token whose role is CUSTOMER and whose e-mail belongs to this business's family. Tests added (`CustomerAcknowledgementTest`, `OnboardingLinkSecurityTest`); `mvn verify` 412 tests, 0 failures.

**Remaining (need manual attention):**
- **Bulk email OTP (BAD_GATEWAY):** check the server mail settings.
- Pages that still use their own toast box: RegisterBusiness, CustomerDetails, Attendance, Delivered customers, Manage services, Salary, Service flow, Plans, Leads. They now appear on screen (fix 1), but in their own style. Move them to `showToast` when those pages are next touched.

## Not done (no data for it yet)
- The design's **Onboarding trend** line chart on the admin overview needs a daily time series from the backend (`/api/admin/summary` returns totals only). The department dashboards already have their own trend chart.
- The portal switcher at the bottom of the design sidebar is a preview control of the design file, not a product feature.

## Check
- `npx tsc -b` ✔, `npx vite build` ✔, `npx vitest run` (in `node:22-alpine`) ✔ 329/329 (with the Renewals, displayDate and showToast tests).
- Checked in the browser against the local stack: login, admin overview, departments, approvals, onboarding head dashboard and customer list, mobile width.
