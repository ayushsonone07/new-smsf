export type ExperienceLetterStatus = "DRAFT" | "ISSUED" | "SENT";

export interface ExperienceLetter {
  id: number;
  letterNumber: string;
  employeeId?: number | null;
  resignationId?: number | null;
  salutation: string;
  employeeName: string;
  employeeCode?: string | null;
  recipientEmail?: string | null;
  designation: string;
  department?: string | null;
  joiningDate: string;
  lastWorkingDay: string;
  issuedDate: string;
  signatoryName: string;
  signatoryDesignation: string;
  status: ExperienceLetterStatus;
  emailSent: boolean;
  sentAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExperienceLetterInput {
  employeeId?: number;
  resignationId?: number;
  salutation: string;
  employeeName: string;
  employeeCode?: string;
  recipientEmail?: string;
  designation: string;
  department?: string;
  joiningDate: string;
  lastWorkingDay: string;
  issuedDate?: string;
  signatoryName?: string;
  signatoryDesignation?: string;
  status?: ExperienceLetterStatus;
  sendEmail?: boolean;
}

export interface ExperienceLetterListParams {
  page?: number;
  size?: number;
  status?: ExperienceLetterStatus | "";
  search?: string;
}

export interface ExperienceLetterSummary {
  totalLetters: number;
  issuedCount: number;
  sentCount: number;
  draftCount: number;
}
