# Backup: /customers/help-support

Created: 2026-12-22 17:03:36 (local)
Source project: new-smsf

## Scope
Customer Help & Support page (UI + feature + functionality).

## Included files
- src/features/customers/pages/CustomerHelpSupportPage.tsx (route page)
- src/components/customers-dashboard/CustomerHelpSupportView.tsx (main UI/logic: ticket list/detail/history/create modal, attachments, status/priority/dept/business lookup)
- src/components/customers-dashboard/CustomerDashboardLayout.tsx (layout wrapper, notifications/business switcher)
- src/components/customers-dashboard/CustomerDashboardSidebar.tsx (nav includes /customers/help-support)
- src/components/customers-dashboard/CustomerDashboardTopbar.tsx
- src/components/customers-dashboard/CustomerDashboard.css (dashboard/help-support styles)
- src/components/customers-dashboard/TicketAttachmentsView.tsx
- src/components/customers-dashboard/api/customer-features.api.ts (help-support/ticket API calls & types used by view)
- src/components/customers-dashboard/api/customer-dashboard.api.ts (supporting dashboard API)
- src/components/customers-dashboard/types/customer-dashboard.types.ts
- src/features/customers/hooks/useCustomerSession.ts
- src/components/ui/RefreshButton.tsx

## Route/reference (not copied as full file)
- Route: /customers/help-support -> CustomerHelpSupportPage (src/app/router.tsx)
- Sidebar nav key: help-support (src/components/customers-dashboard/CustomerDashboardSidebar.tsx)

## Restore
Copy files back to the same paths under 
ew-smsf/ (overwrite after review).
