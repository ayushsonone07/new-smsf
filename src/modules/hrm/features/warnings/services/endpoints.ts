export const WARNINGS_ENDPOINTS = {
  warnings: "/api/v1/warnings",
  summary: "/api/v1/warnings/summary",
  myWarnings: "/api/v1/warnings/my",
  assignableEmployees: "/api/v1/warnings/assignable-employees",
} as const;

export const WARNINGS_ENDPOINT_BUILDERS = {
  warning: (id: number | string) => `/api/v1/warnings/${id}`,
  acknowledge: (id: number | string) => `/api/v1/warnings/${id}/acknowledge`,
  status: (id: number | string) => `/api/v1/warnings/${id}/status`,
  send: (id: number | string) => `/api/v1/warnings/${id}/send`,
  employeeCount: (employeeId: number | string) => `/api/v1/warnings/employee/${employeeId}/count`,
} as const;
