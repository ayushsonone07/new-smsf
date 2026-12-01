import axios, { isAxiosError } from "axios";

import { http } from "@shared/services";

import { readCachedUser, parseJwtPayload } from "../store";
import { normalizeAuthUser, normalizeRole, type AuthUser, type Role } from "../types";

const TASKCRM_HRM_ADMIN_LOGIN_URL = "/api/hrm/admin-login";

function readCrmAuthToken(): string | null {
  try {
    const smsfRaw = sessionStorage.getItem("smsf.auth.session");
    if (smsfRaw) {
      const parsed = JSON.parse(smsfRaw);
      if (parsed?.token) return String(parsed.token);
    }
  } catch {}
  const sessionToken = sessionStorage.getItem("token") || localStorage.getItem("token");
  if (sessionToken) return sessionToken;
  if (typeof document !== "undefined") {
    const cookieToken = document.cookie.split("; ").reduce((r, v) => {
      const parts = v.split("=");
      return parts[0] === "token" ? decodeURIComponent(parts[1]) : r;
    }, null as string | null);
    if (cookieToken) return cookieToken;
  }
  return null;
}

export interface CrmAdminLoginResponse {
  token: string;
  refreshToken?: string;
  userId: number;
  email: string;
  role: string;
}

/**
 * Authenticates the CRM SuperAdmin into the HRM module.
 *
 * Calls the TaskCRM backend's authenticated SuperAdmin endpoint (/api/hrm/admin-login),
 * which validates the CRM SuperAdmin JWT and exchanges server-side credentials with HRM.
 */
export const crmAdminAuthService = {
  /**
   * Call the TaskCRM admin login bridge endpoint to get an HRM token.
   * Returns the token data on success, throws on failure.
   */
  async loginWithCrmAdmin(): Promise<CrmAdminLoginResponse> {
    const crmToken = readCrmAuthToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (crmToken) {
      headers.Authorization = `Bearer ${crmToken}`;
    }

    const smsbResponse = await axios.post(
      TASKCRM_HRM_ADMIN_LOGIN_URL,
      {},
      {
        headers,
        withCredentials: true,
        timeout: 6000,
      },
    );
    const raw = smsbResponse.data;
    const data: any = raw && typeof raw === "object" && "data" in raw && raw.data ? raw.data : raw;

    if (!data) {
      throw new Error("Empty response received from CRM Admin login");
    }

    const token = data.token || data.accessToken;
    const refreshToken =
      data.refreshToken || data.refresh_token || (data.data?.refreshToken) || (data.data?.refresh_token);
    const userId = Number(data.userId ?? data.id ?? 1);
    const email = data.email || "admin@hrm.com";
    const role = (normalizeRole(data.role) as Role) || "ADMIN";

    if (!token) {
      throw new Error("Token missing from CRM Admin login response");
    }

    // Store the HRM token, refresh token and user in localStorage
    localStorage.setItem("hrm_token", token);
    if (refreshToken) {
      localStorage.setItem("hrm_refresh_token", refreshToken);
    }
    const hrmUser: AuthUser = {
      id: userId,
      email,
      name: data.name || (email.includes("@") ? email.split("@")[0] : "Admin"),
      role,
    };
    localStorage.setItem("mbg.auth.user", JSON.stringify(hrmUser));

    return {
      token,
      refreshToken: refreshToken || undefined,
      userId,
      email,
      role,
    };
  },

  /**
   * Returns cached auth user from localStorage or derives it from token.
   */
  getCachedUser(): AuthUser | null {
    return readCachedUser();
  },

  /**
   * Check if current session user is a CRM SuperAdmin.
   */
  isCurrentSessionSuperAdmin(): boolean {
    try {
      const smsfRaw = sessionStorage.getItem("smsf.auth.session");
      if (smsfRaw) {
        try {
          const parsed = JSON.parse(smsfRaw);
          const r = String(parsed?.user?.role || "").toUpperCase().replace(/[- ]/g, "_");
          if (r === "ADMIN" || r === "SUPERADMIN" || r === "SUPER_ADMIN") {
            return true;
          }
        } catch {}
      }

      const rawRole = sessionStorage.getItem("role") || localStorage.getItem("role") || "";
      const normalizedRole = rawRole.toUpperCase().replace(/[- ]/g, "_");
      if (normalizedRole === "SUPERADMIN" || normalizedRole === "SUPER_ADMIN") {
        return true;
      }

      const getCookie = (name: string): string | null => {
        if (typeof document === "undefined") return null;
        return document.cookie.split("; ").reduce((r, v) => {
          const parts = v.split("=");
          return parts[0] === name ? decodeURIComponent(parts[1]) : r;
        }, null as string | null);
      };

      const crmToken = sessionStorage.getItem("token") || getCookie("token");
      if (crmToken) {
        const payload = parseJwtPayload(crmToken);
        if (payload) {
          const tokenRole = String(payload.role || payload.userRole || payload.authorities || "")
            .toUpperCase()
            .replace(/[- ]/g, "_");
          if (
            tokenRole === "SUPERADMIN" ||
            tokenRole === "SUPER_ADMIN" ||
            tokenRole.includes("SUPER_ADMIN")
          ) {
            return true;
          }
        }
      }
    } catch {
      // ignore
    }
    return false;
  },

  /**
   * Check if a valid HRM token exists in localStorage.
   */
  hasValidToken(): boolean {
    const token = localStorage.getItem("hrm_token");
    return !!token;
  },

  /**
   * Get the stored HRM token.
   */
  getToken(): string | null {
    return localStorage.getItem("hrm_token");
  },

  /**
   * Clear the stored HRM token, refresh token and cached user.
   */
  clearToken(): void {
    if (typeof window !== "undefined") {
      localStorage.removeItem("hrm_token");
      localStorage.removeItem("hrm_refresh_token");
      localStorage.removeItem("mbg.auth.user");
      sessionStorage.removeItem("hrm_token");
      sessionStorage.removeItem("hrm_refresh_token");
      sessionStorage.removeItem("mbg.auth.user");
    }
  },

  /**
   * Get the stored HRM refresh token.
   */
  getRefreshToken(): string | null {
    if (typeof window !== "undefined") {
      return localStorage.getItem("hrm_refresh_token");
    }
    return null;
  },

  /**
   * Validate the current HRM token by calling the /auth/me endpoint.
   * Returns the user data if valid, null otherwise.
   */
  async validateToken(): Promise<AuthUser | null> {
    const cached = readCachedUser();
    try {
      const token = this.getToken();
      if (!token) return null;

      const response = await http.get<{ status?: string; message?: string; data?: any }>(
        "/api/v1/auth/me",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          _skipAuthRefresh: true,
          timeout: 4000,
        } as any,
      );

      const raw = response.data;
      const rawUser = raw && typeof raw === "object" && "data" in raw && raw.data ? raw.data : raw;
      if (rawUser && (rawUser.id || rawUser.email)) {
        const user = normalizeAuthUser(rawUser);
        localStorage.setItem("mbg.auth.user", JSON.stringify(user));
        return user;
      }
    } catch (error: unknown) {
      if (isAxiosError(error)) {
        if (error.response?.status === 401) {
          this.clearToken();
          return null;
        }
        // If it's a network error or 5xx server error, rethrow so caller knows backend is unreachable
        if (!error.response || (error.response.status >= 500 && error.response.status <= 504)) {
          throw error;
        }
      }
      return null;
    }
    return null;
  },
};
