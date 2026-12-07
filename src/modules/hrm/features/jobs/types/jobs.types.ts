export type JobPostingStatus = "DRAFT" | "OPEN" | "CLOSED";

export type JobWorkMode = "ON_SITE" | "HYBRID" | "REMOTE";

export type JobPriority = "URGENT" | "HIGH" | "NORMAL";

export type JobEmploymentType =
  | "FULL_TIME"
  | "PART_TIME"
  | "INTERNSHIP"
  | "CONTRACT"
  | "REMOTE";

export type JobApplicationStatus =
  | "NEW"
  | "SHORTLISTED"
  | "INTERVIEW_SCHEDULED"
  | "REJECTED"
  | "HIRED";

export interface JobPosting {
  id: number;
  jobCode: string;
  title: string;
  slug: string;
  department?: string | null;
  location?: string | null;
  employmentType: JobEmploymentType;
  experienceRequired?: string | null;
  salaryRange?: string | null;
  openingsCount: number;
  skills?: string | null;
  summary?: string | null;
  description?: string | null;
  responsibilities?: string | null;
  qualifications?: string | null;
  closingDate?: string | null;
  publishedAt?: string | null;
  status: JobPostingStatus;
  workMode?: JobWorkMode | string | null;
  priority?: JobPriority | string | null;
  hiringManagerName?: string | null;
  applicationCount: number;
  shortlistedCount?: number;
  interviewCount?: number;
  hiredCount?: number;
  rejectedCount?: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface JobPostingInput {
  title: string;
  department?: string;
  location?: string;
  employmentType?: JobEmploymentType;
  experienceRequired?: string;
  salaryRange?: string;
  openingsCount?: number;
  skills?: string;
  summary?: string;
  description?: string;
  responsibilities?: string;
  qualifications?: string;
  closingDate?: string;
  status?: JobPostingStatus;
  workMode?: JobWorkMode | string;
  priority?: JobPriority | string;
  hiringManagerName?: string;
}

export interface JobPostingSummary {
  totalJobs: number;
  openJobs: number;
  draftJobs: number;
  closedJobs: number;
  totalApplications: number;
  newApplications: number;
}

export interface JobPostingListParams {
  page?: number;
  size?: number;
  status?: JobPostingStatus | "";
  employmentType?: JobEmploymentType | "";
  search?: string;
}

export interface JobApplication {
  id: number;
  applicationCode?: string | null;
  jobPostingId: number;
  jobCode: string;
  jobTitle: string;
  applicantName: string;
  email: string;
  phone: string;
  city?: string | null;
  totalExperience?: string | null;
  currentCtc?: string | null;
  expectedCtc?: string | null;
  noticePeriod?: string | null;
  linkedinUrl?: string | null;
  portfolioUrl?: string | null;
  coverLetter?: string | null;
  resumeUrl?: string | null;
  resumeFileName?: string | null;
  status: JobApplicationStatus;
  hrNotes?: string | null;
  rating?: number | null;
  linkedCandidateId?: number | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface JobApplicationListParams {
  page?: number;
  size?: number;
  jobPostingId?: number | "";
  status?: JobApplicationStatus | "";
  search?: string;
}
