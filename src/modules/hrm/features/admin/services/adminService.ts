import { http } from "@shared/services";
import type { ApiEnvelope } from "@shared/services";

export type LocationScope = "ALL" | "NOIDA" | "JABALPUR";

export interface CreateUserInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: string;
  departmentId?: number;
  locationScope?: LocationScope;
}

export interface HrUserScope {
  userId: number;
  name: string;
  email: string;
  phone: string;
  role?: string;
  departmentName: string | null;
  locationScope: LocationScope;
}

export const ADMIN_ENDPOINTS = {
  createAdmin: "/api/v1/admin/create-admin",
  createManager: "/api/v1/admin/create-manager",
  createUser: "/api/v1/admin/users",
  hrUsers: "/api/v1/admin/hr-users",
  hrUserScope: (userId: number) => `/api/v1/admin/hr-users/${userId}/location-scope`,
  createHrLegacy: "/manager/api/v1/create_new_hr",
} as const;

export const adminService = {
  async createUser(input: CreateUserInput): Promise<string> {
    const { data } = await http.post<ApiEnvelope<string>>(ADMIN_ENDPOINTS.createUser, {
      name: input.name,
      email: input.email,
      phone: input.phone,
      password: input.password,
      role: input.role.toLowerCase(),
      departmentId: input.departmentId,
      locationScope: ["HR", "SUB_HR"].includes(input.role.toUpperCase()) ? (input.locationScope ?? "ALL") : undefined,
    });
    return data.message;
  },
  async createAdmin(input: CreateUserInput): Promise<string> {
    const { data } = await http.post<ApiEnvelope<string>>(ADMIN_ENDPOINTS.createAdmin, input);
    return data.message;
  },
  async createManager(input: CreateUserInput): Promise<string> {
    const { data } = await http.post<ApiEnvelope<string>>(ADMIN_ENDPOINTS.createManager, input);
    return data.message;
  },
  async listHrUsers(): Promise<HrUserScope[]> {
    const { data } = await http.get<ApiEnvelope<HrUserScope[]>>(ADMIN_ENDPOINTS.hrUsers);
    return data.data ?? [];
  },
  async updateHrLocationScope(userId: number, locationScope: LocationScope): Promise<HrUserScope> {
    const { data } = await http.patch<ApiEnvelope<HrUserScope>>(
      ADMIN_ENDPOINTS.hrUserScope(userId),
      { locationScope },
    );
    return data.data;
  },
};
