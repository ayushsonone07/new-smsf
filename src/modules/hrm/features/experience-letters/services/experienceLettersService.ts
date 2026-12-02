import type { HrApiEnvelope, PaginationMeta } from "@shared/types";
import { HrApiException, hrApiGet, hrApiGetPaged, http } from "@shared/services";

import { EXPERIENCE_LETTERS_ENDPOINT_BUILDERS, EXPERIENCE_LETTERS_ENDPOINTS } from "./endpoints";
import type {
  ExperienceLetter,
  ExperienceLetterInput,
  ExperienceLetterListParams,
  ExperienceLetterStatus,
  ExperienceLetterSummary,
} from "../types";

function queryString(params: ExperienceLetterListParams): string {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== "");
  if (entries.length === 0) return "";
  return `?${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join("&")}`;
}

function unwrap<T>(envelope: HrApiEnvelope<T>): T {
  if (!envelope.success || envelope.data === null) {
    throw new HrApiException(envelope.error ?? { code: "UNKNOWN", message: "Unknown error" });
  }
  return envelope.data;
}

export const experienceLettersService = {
  async list(params: ExperienceLetterListParams): Promise<{ data: ExperienceLetter[]; meta: PaginationMeta }> {
    return hrApiGetPaged<ExperienceLetter[]>(EXPERIENCE_LETTERS_ENDPOINTS.letters + queryString(params));
  },

  async summary(): Promise<ExperienceLetterSummary> {
    return hrApiGet<ExperienceLetterSummary>(EXPERIENCE_LETTERS_ENDPOINTS.summary);
  },

  async myLetters(): Promise<ExperienceLetter[]> {
    return hrApiGet<ExperienceLetter[]>(EXPERIENCE_LETTERS_ENDPOINTS.myLetters);
  },

  async create(input: ExperienceLetterInput): Promise<ExperienceLetter> {
    const { data } = await http.post<HrApiEnvelope<ExperienceLetter>>(EXPERIENCE_LETTERS_ENDPOINTS.letters, input);
    return unwrap(data);
  },

  async updateStatus(id: number, status: ExperienceLetterStatus): Promise<ExperienceLetter> {
    const { data } = await http.patch<HrApiEnvelope<ExperienceLetter>>(
      EXPERIENCE_LETTERS_ENDPOINT_BUILDERS.status(id),
      { status },
    );
    return unwrap(data);
  },

  async sendEmail(id: number): Promise<ExperienceLetter> {
    const { data } = await http.post<HrApiEnvelope<ExperienceLetter>>(
      EXPERIENCE_LETTERS_ENDPOINT_BUILDERS.send(id),
      {},
    );
    return unwrap(data);
  },

  async delete(id: number): Promise<void> {
    await http.delete(EXPERIENCE_LETTERS_ENDPOINT_BUILDERS.letter(id));
  },

  async fetchPdfBlob(id: number): Promise<Blob> {
    const response = await http.get<Blob>(EXPERIENCE_LETTERS_ENDPOINT_BUILDERS.pdf(id), {
      responseType: "blob",
    });
    return response.data;
  },

  async downloadPdf(id: number, fileName: string): Promise<void> {
    const blob = await this.fetchPdfBlob(id);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
