import { hrApiGet, hrApiPatch, hrApiPost } from "@shared/services";

import type { CreateEmployeeTaskInput, EmployeeTask, EmployeeTaskStatus, TaskAssignee } from "../types/tasks.types";

const BASE = "/api/v1/tasks";

export const taskService = {
  list(scope: "mine" | "assigned"): Promise<EmployeeTask[]> {
    return hrApiGet<EmployeeTask[]>(`${BASE}?scope=${scope}`);
  },
  assignees(): Promise<TaskAssignee[]> {
    return hrApiGet<TaskAssignee[]>(`${BASE}/assignees`);
  },
  create(input: CreateEmployeeTaskInput): Promise<EmployeeTask> {
    return hrApiPost<EmployeeTask, CreateEmployeeTaskInput>(BASE, input);
  },
  updateStatus(id: number, status: EmployeeTaskStatus): Promise<EmployeeTask> {
    return hrApiPatch<EmployeeTask, { status: EmployeeTaskStatus }>(`${BASE}/${id}/status`, { status });
  },
};