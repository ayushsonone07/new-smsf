export interface PolicySection {
  sectionNumber: number;
  title: string;
  points: string[];
  newSection?: boolean;
  updatedPointIndices?: number[];
}

export interface PolicyStatus {
  acknowledged: boolean;
  policyVersion?: string;
  acceptedAt?: string | null;
  signatureName?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
}

export interface CompanyPolicy {
  companyName: string;
  title: string;
  version: string;
  effectiveDate: string;
  changeSummary?: string | null;
  updatedByName?: string | null;
  sections: PolicySection[];
  myStatus?: PolicyStatus | null;
}

export interface PublishCompanyPolicyInput {
  companyName: string;
  title: string;
  effectiveDate?: string;
  changeSummary?: string;
  sections: Array<{
    sectionNumber: number;
    title: string;
    points: string[];
  }>;
}

export interface PolicyAcceptanceInput {
  policyVersion?: string;
  signatureName: string;
  agreed: boolean;
}

export interface EmployeePolicyAcknowledgmentItem {
  employeeId: number;
  employeeCode: string;
  employeeName: string | null;
  departmentName: string | null;
  designationTitle: string | null;
  acknowledged: boolean;
  policyVersion: string;
  acceptedAt: string | null;
  signatureName: string | null;
  ipAddress: string | null;
}

export interface PolicyAcknowledgmentsSummary {
  totalEmployees: number;
  acceptedCount: number;
  pendingCount: number;
  policyVersion: string;
  acknowledgments: EmployeePolicyAcknowledgmentItem[];
}
