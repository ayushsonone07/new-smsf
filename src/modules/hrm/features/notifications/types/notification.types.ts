export type NotificationType =
  | "LEAVE_APPLIED"
  | "LEAVE_APPROVED"
  | "LEAVE_REJECTED"
  | "LEAVE_CANCELLED"
  | "PAYROLL_PAID"
  | "RESIGNATION_SUBMITTED"
  | "RESIGNATION_APPROVED"
  | "RESIGNATION_REJECTED"
  | "RESIGNATION_WITHDRAWN"
  | "WARNING_ISSUED"
  | "WARNING_ACKNOWLEDGED"
  | "TERMINATION_REVOKED"
  | "REVIEW_STARTED"
  | "REVIEW_COMPLETED"
  | "ANNOUNCEMENT_PUBLISHED"
  | "HOLIDAY_ADDED"
  | "HOLIDAY_UPDATED"
  | "HOLIDAY_REMOVED"
  | "TASK_ASSIGNED"
  | "TASK_STATUS_UPDATED";

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationPage {
  items: AppNotification[];
  page: number;
  size: number;
  total: number;
  hasMore: boolean;
  unreadCount: number;
}

export interface NotificationListParams {
  page?: number;
  size?: number;
  unreadOnly?: boolean;
}
