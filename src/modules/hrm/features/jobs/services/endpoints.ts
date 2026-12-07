export const JOBS_ENDPOINTS = {
  jobs: "/api/v1/jobs",
  summary: "/api/v1/jobs/summary",
  applications: "/api/v1/jobs/applications",
} as const;

export const JOBS_ENDPOINT_BUILDERS = {
  job: (id: number | string) => `/api/v1/jobs/${id}`,
  jobStatus: (id: number | string) => `/api/v1/jobs/${id}/status`,
  applicationStatus: (applicationId: number | string) =>
    `/api/v1/jobs/applications/${applicationId}/status`,
  moveToCandidates: (applicationId: number | string) =>
    `/api/v1/jobs/applications/${applicationId}/move-to-candidates`,
} as const;
