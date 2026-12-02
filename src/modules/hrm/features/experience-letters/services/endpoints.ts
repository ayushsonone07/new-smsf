export const EXPERIENCE_LETTERS_ENDPOINTS = {
  letters: "/api/v1/experience-letters",
  summary: "/api/v1/experience-letters/summary",
  myLetters: "/api/v1/experience-letters/my",
} as const;

export const EXPERIENCE_LETTERS_ENDPOINT_BUILDERS = {
  letter: (id: number | string) => `/api/v1/experience-letters/${id}`,
  status: (id: number | string) => `/api/v1/experience-letters/${id}/status`,
  send: (id: number | string) => `/api/v1/experience-letters/${id}/send`,
  pdf: (id: number | string) => `/api/v1/experience-letters/${id}/pdf`,
} as const;
