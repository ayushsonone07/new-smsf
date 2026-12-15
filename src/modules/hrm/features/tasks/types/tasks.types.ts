export type EmployeeTaskStatus = "TODO" | "IN_PROGRESS" | "COMPLETED";
export type EmployeeTaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface EmployeeTask {
  id: number;
  title: string;
  description: string | null;
  assigneeId: number;
  assigneeName: string;
  assigneeEmployeeCode: string;
  departmentName: string | null;
  assignedById: number;
  assignedByName: string;
  dueDate: string | null;
  priority: EmployeeTaskPriority;
  status: EmployeeTaskStatus;
  createdAt: string;
  completedAt: string | null;
}

export interface TaskAssignee {
  id: number;
  name: string;
  employeeCode: string;
  departmentName: string | null;
  email: string;
}

export interface CreateEmployeeTaskInput {
  title: string;
  description?: string;
  assigneeId: number;
  dueDate?: string;
  priority: EmployeeTaskPriority;
}