export type PayrollStatus =
  | "DRAFT"
  | "CALCULATED"
  | "APPROVED"
  | "PROCESSED"
  | "PAID"
  | "CANCELLED";

export type SalaryStructureStatus = "ACTIVE" | "INACTIVE";

export type PaymentMethod = "BANK_TRANSFER" | "CASH" | "CHEQUE" | "UPI" | "WALLET" | "INTERNAL";

export type PaymentStatus = "PENDING" | "PAID" | "FAILED";

export type EarningType =
  | "BASIC"
  | "HRA"
  | "CONVEYANCE"
  | "MEDICAL"
  | "SPECIAL_ALLOWANCE"
  | "OTHER"
  | "INCENTIVE"
  | "CRA"
  | "STIPEND"
  | "BONUS"
  | "OVERTIME";

export type DeductionType =
  | "PF"
  | "ESI"
  | "TDS"
  | "PROFESSIONAL_TAX"
  | "UNPAID_LEAVE"
  | "HALF_DAY"
  | "ABSENT"
  | "INSURANCE"
  | "OTHER";

export interface SalaryStructureCustomItem {
  id?: number;
  description: string;
  amount: string | number;
}

export interface SalaryStructure {
  id: number;
  employeeId: number;
  employeeName?: string | null;
  employeeCode?: string | null;
  fixedSalary?: string | null;
  stipend?: string | null;
  basicSalary: string;
  hra: string;
  specialAllowance: string;
  otherAllowance: string;
  incentive?: string | null;
  cra?: string | null;
  grossSalary?: string | null;
  pfEnabled: boolean;
  esiEnabled: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  status: SalaryStructureStatus;
  customEarnings?: SalaryStructureCustomItem[];
  customDeductions?: SalaryStructureCustomItem[];
  totalCustomDeductions?: string | null;
}

export interface SalaryStructureInput {
  employeeId: number;
  fixedSalary?: string;
  stipend?: string;
  basicSalary: string;
  hra: string;
  specialAllowance: string;
  otherAllowance: string;
  incentive?: string;
  cra?: string;
  pfEnabled: boolean;
  esiEnabled: boolean;
  effectiveFrom: string;
  customEarnings?: { description: string; amount: string }[];
  customDeductions?: { description: string; amount: string }[];
}

export interface SkippedEmployee {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  departmentName?: string;
  reason: string;
}

export interface GeneratePayrollBatchResult {
  payrolls: Payroll[];
  skippedEmployees: SkippedEmployee[];
  totalAttempted: number;
  generatedCount: number;
  skippedCount: number;
}

export interface GeneratePayrollInput {
  month: number;
  year: number;
  employeeId?: number | null;
  force?: boolean;
}

export interface PayrollSummary {
  totalEmployees: number;
  totalGrossSalary: string;
  totalDeductions: string;
  totalNetSalary: string;
  draftCount: number;
  calculatedCount: number;
  approvedCount: number;
  processedCount: number;
  paidCount: number;
}

export interface PayrollEarning {
  earningType: EarningType;
  description: string;
  amount: string;
}

export interface PayrollDeduction {
  deductionType: DeductionType;
  description: string;
  amount: string;
}

export interface Payslip {
  id: number;
  payrollId: number;
  payslipNumber: string;
  generatedAt: string;
  filePath?: string | null;
}

export interface PaymentRecord {
  id: number;
  payrollId: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionReference?: string | null;
  amount: string;
  status: PaymentStatus;
  employeeName?: string | null;
  employeeCode?: string | null;
  payrollMonth?: number | null;
  payrollYear?: number | null;
}

export interface Payroll {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  departmentName?: string | null;
  designationTitle?: string | null;
  payrollMonth: number;
  payrollYear: number;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  halfDayAttendance: number;
  grossSalary: string;
  totalEarnings: string;
  totalDeductions: string;
  netSalary: string;
  status: PayrollStatus;
  processedAt?: string | null;
}

export interface PayrollDetails extends Payroll {
  earnings: PayrollEarning[];
  deductions: PayrollDeduction[];
  payslip: Payslip | null;
  payments: PaymentRecord[];
}

export interface PayslipDetails {
  companyName: string;
  companyAddress?: string | null;
  companyEmail?: string | null;
  companyPhone?: string | null;
  payrollId: number;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  departmentName?: string | null;
  designationTitle?: string | null;
  location?: string | null;
  panNumber?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  joiningDate?: string | null;
  payDays?: number | null;
  netPayInWords?: string | null;
  payslipDate?: string | null;
  payrollMonth: number;
  payrollYear: number;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  halfDayAttendance: number;
  earnings: PayrollEarning[];
  deductions: PayrollDeduction[];
  grossSalary: string;
  totalEarnings: string;
  totalDeductions: string;
  netSalary: string;
  status: PayrollStatus;
  payslipNumber?: string | null;
  paymentDate?: string | null;
  transactionReference?: string | null;
}

export interface PayrollListParams {
  page?: number;
  size?: number;
  employeeId?: number;
  month?: number | "";
  year?: number | "";
  status?: PayrollStatus | "";
  departmentId?: number;
  q?: string;
  sort?: string;
}

export interface PayrollPaymentInput {
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  amount: string;
}

export const PAYROLL_STATUS_LABELS: Record<PayrollStatus, string> = {
  DRAFT: "Draft",
  CALCULATED: "Calculated",
  APPROVED: "Approved",
  PROCESSED: "Processed",
  PAID: "Paid",
  CANCELLED: "Cancelled",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "Bank Transfer",
  CASH: "Cash",
  CHEQUE: "Cheque",
  UPI: "UPI",
  WALLET: "Wallet",
  INTERNAL: "Internal Transfer",
};

export const EARNING_LABELS: Record<EarningType, string> = {
  BASIC: "Basic",
  HRA: "HRA",
  CONVEYANCE: "Conveyance",
  MEDICAL: "Medical",
  SPECIAL_ALLOWANCE: "Special Allowance",
  OTHER: "Other Allowance",
  INCENTIVE: "Incentive",
  CRA: "CRA",
  STIPEND: "Stipend",
  BONUS: "Bonus",
  OVERTIME: "Overtime",
};

export const DEDUCTION_LABELS: Record<DeductionType, string> = {
  PF: "Provident Fund",
  ESI: "ESI",
  TDS: "TDS",
  PROFESSIONAL_TAX: "Professional Tax",
  UNPAID_LEAVE: "Excess Casual Leave",
  HALF_DAY: "Half-Day Attendance",
  ABSENT: "Absent",
  INSURANCE: "Insurance",
  OTHER: "Other",
};

export interface BulkApproveInput {
  payrollIds: number[];
}

export interface BulkPaymentInput {
  payrollIds: number[];
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
}

export interface BulkActionResult {
  totalRequested: number;
  successfulCount: number;
  skippedCount: number;
  message: string;
}


export interface BulkSalaryStructureImportResult {
  totalRows: number;
  successCount: number;
  failedCount: number;
  errors: string[];
  message: string;
}
