import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  ClipboardList,
  LogOut,
  Megaphone,
  PartyPopper,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  Wallet,
} from "lucide-react";

import { cn } from "@hrm/lib/utils";

import { timeAgo } from "../utils/timeAgo";

import type { AppNotification, NotificationType } from "../types";

const TYPE_STYLE: Record<NotificationType, { icon: typeof Bell; className: string }> = {
  LEAVE_APPLIED: { icon: CalendarClock, className: "bg-info-soft text-info" },
  LEAVE_APPROVED: { icon: CalendarCheck, className: "bg-success-soft text-success" },
  LEAVE_REJECTED: { icon: CalendarX, className: "bg-danger-soft text-danger" },
  LEAVE_CANCELLED: { icon: CalendarX, className: "bg-muted text-muted-foreground" },
  PAYROLL_PAID: { icon: Wallet, className: "bg-success-soft text-success" },
  RESIGNATION_SUBMITTED: { icon: LogOut, className: "bg-warning-soft text-warning" },
  RESIGNATION_APPROVED: { icon: LogOut, className: "bg-success-soft text-success" },
  RESIGNATION_REJECTED: { icon: LogOut, className: "bg-danger-soft text-danger" },
  RESIGNATION_WITHDRAWN: { icon: LogOut, className: "bg-muted text-muted-foreground" },
  WARNING_ISSUED: { icon: ShieldAlert, className: "bg-danger-soft text-danger" },
  WARNING_ACKNOWLEDGED: { icon: ShieldCheck, className: "bg-info-soft text-info" },
  TERMINATION_REVOKED: { icon: UserCheck, className: "bg-success-soft text-success" },
  REVIEW_STARTED: { icon: Star, className: "bg-info-soft text-info" },
  REVIEW_COMPLETED: { icon: Star, className: "bg-warning-soft text-warning" },
  ANNOUNCEMENT_PUBLISHED: { icon: Megaphone, className: "bg-primary-soft text-primary" },
  HOLIDAY_ADDED: { icon: PartyPopper, className: "bg-warning-soft text-warning" },
  HOLIDAY_UPDATED: { icon: PartyPopper, className: "bg-info-soft text-info" },
  HOLIDAY_REMOVED: { icon: CalendarX, className: "bg-muted text-muted-foreground" },
  TASK_ASSIGNED: { icon: ClipboardList, className: "bg-primary-soft text-primary" },
  TASK_STATUS_UPDATED: { icon: ClipboardList, className: "bg-info-soft text-info" },
};


interface NotificationItemProps {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
  compact?: boolean;
}

export function NotificationItem({ notification, onOpen, compact = false }: NotificationItemProps) {
  const style = TYPE_STYLE[notification.type] ?? { icon: Bell, className: "bg-primary-soft text-primary" };
  const Icon = style.icon;

  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 text-left transition-colors hover:bg-muted/50",
        compact ? "px-4 py-3" : "rounded-lg px-4 py-3.5",
        !notification.read && "bg-primary-soft/30",
      )}
    >
      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", style.className)}>
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className={cn("truncate text-xs text-foreground", notification.read ? "font-medium" : "font-bold")}>
            {notification.title}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(notification.createdAt)}</span>
        </span>
        <span className={cn("mt-0.5 block text-[11px] text-muted-foreground", compact && "line-clamp-2")}>
          {notification.message}
        </span>
      </span>
      {!notification.read ? (
        <span aria-label="Unread" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
      ) : null}
    </button>
  );
}
