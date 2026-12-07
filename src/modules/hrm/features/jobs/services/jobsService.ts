import type { HrApiEnvelope, PaginationMeta } from "@shared/types";
import { HrApiException, hrApiGet, hrApiGetPaged, http } from "@shared/services";

import { JOBS_ENDPOINT_BUILDERS, JOBS_ENDPOINTS } from "./endpoints";
import type {
  JobApplication,
  JobApplicationListParams,
  JobApplicationStatus,
  JobPosting,
  JobPostingInput,
  JobPostingListParams,
  JobPostingStatus,
  JobPostingSummary,
} from "../types";

function queryString(params: Record<string, unknown>): string {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== "");
  if (entries.length === 0) return "";
  return `?${entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&")}`;
}

function unwrap<T>(envelope: HrApiEnvelope<T>): T {
  if (!envelope.success || envelope.data === null) {
    throw new HrApiException(envelope.error ?? { code: "UNKNOWN", message: "Unknown error" });
  }
  return envelope.data;
}

export const jobsService = {
  async list(params: JobPostingListParams): Promise<{ data: JobPosting[]; meta: PaginationMeta }> {
    return hrApiGetPaged<JobPosting[]>(
      JOBS_ENDPOINTS.jobs + queryString(params as Record<string, unknown>),
    );
  },

  async summary(): Promise<JobPostingSummary> {
    return hrApiGet<JobPostingSummary>(JOBS_ENDPOINTS.summary);
  },

  async create(input: JobPostingInput): Promise<JobPosting> {
    const { data } = await http.post<HrApiEnvelope<JobPosting>>(JOBS_ENDPOINTS.jobs, input);
    return unwrap(data);
  },

  async update(id: number, input: JobPostingInput): Promise<JobPosting> {
    const { data } = await http.put<HrApiEnvelope<JobPosting>>(
      JOBS_ENDPOINT_BUILDERS.job(id),
      input,
    );
    return unwrap(data);
  },

  async updateStatus(id: number, status: JobPostingStatus): Promise<JobPosting> {
    const { data } = await http.patch<HrApiEnvelope<JobPosting>>(
      JOBS_ENDPOINT_BUILDERS.jobStatus(id),
      { status },
    );
    return unwrap(data);
  },

  async delete(id: number): Promise<void> {
    await http.delete(JOBS_ENDPOINT_BUILDERS.job(id));
  },

  async listApplications(
    params: JobApplicationListParams,
  ): Promise<{ data: JobApplication[]; meta: PaginationMeta }> {
    return hrApiGetPaged<JobApplication[]>(
      JOBS_ENDPOINTS.applications + queryString(params as Record<string, unknown>),
    );
  },

  async updateApplicationStatus(
    applicationId: number,
    status: JobApplicationStatus,
    hrNotes?: string,
    rating?: number | null,
  ): Promise<JobApplication> {
    const { data } = await http.patch<HrApiEnvelope<JobApplication>>(
      JOBS_ENDPOINT_BUILDERS.applicationStatus(applicationId),
      { status, hrNotes, ...(rating ? { rating } : {}) },
    );
    return unwrap(data);
  },

  async moveToCandidates(applicationId: number): Promise<JobApplication> {
    const { data } = await http.post<HrApiEnvelope<JobApplication>>(
      JOBS_ENDPOINT_BUILDERS.moveToCandidates(applicationId),
    );
    return unwrap(data);
  },

  async downloadResume(resumeUrl: string, fileName: string): Promise<void> {
    const response = await http.get<Blob>(resumeUrl, { responseType: "blob" });
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", fileName || "resume.pdf");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  async viewResume(resumeUrl: string): Promise<void> {
    const response = await http.get<Blob>(resumeUrl, { responseType: "blob" });
    const isPdf = resumeUrl.toLowerCase().includes(".pdf");
    const mimeType = isPdf
      ? "application/pdf"
      : response.data.type || String(response.headers["content-type"] ?? "") || "application/pdf";
    const blob = new Blob([response.data], { type: mimeType });
    const url = window.URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
  },
};
