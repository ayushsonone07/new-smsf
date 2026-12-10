import { apiGet, apiPost } from "@shared/services";

import type { AppNotification, NotificationListParams, NotificationPage } from "../types";

const BASE = "/api/v1/notifications";

export const notificationService = {
  list({ page = 0, size = 20, unreadOnly = false }: NotificationListParams = {}): Promise<NotificationPage> {
    return apiGet<NotificationPage>(`${BASE}?page=${page}&size=${size}&unreadOnly=${unreadOnly}`);
  },

  unreadCount(): Promise<number> {
    return apiGet<number>(`${BASE}/unread-count`);
  },

  markRead(id: number): Promise<AppNotification> {
    return apiPost<AppNotification>(`${BASE}/${id}/read`);
  },

  markAllRead(): Promise<number> {
    return apiPost<number>(`${BASE}/read-all`);
  },
};
