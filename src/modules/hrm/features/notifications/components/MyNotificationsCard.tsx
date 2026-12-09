import { useState } from "react";

import { BellRing, CheckCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Card, EmptyState, TableSkeleton } from "@shared/components/ui";
import { getApiErrorMessage } from "@shared/lib";
import { cn } from "@hrm/lib/utils";

import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
} from "../hooks";
import { NotificationItem } from "./NotificationItem";

import type { AppNotification } from "../types";

const PAGE_SIZE = 20;

/** The signed-in user's own in-app notifications (leave applied / approved / rejected / cancelled). */
export function MyNotificationsCard() {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const query = useNotificationList({ page, size: PAGE_SIZE, unreadOnly });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = query.data?.items ?? [];
  const unreadCount = query.data?.unreadCount ?? 0;
  const total = query.data?.total ?? 0;

  function open(notification: AppNotification) {
    if (!notification.read) markRead.mutate(notification.id);
    if (notification.link) void navigate(notification.link);
  }

  function switchFilter(next: boolean) {
    setUnreadOnly(next);
    setPage(0);
  }

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 font-extrabold text-card-foreground">
            <BellRing size={18} className="text-primary" />
            Your Notifications
            {unreadCount > 0 ? (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                {unreadCount} new
              </span>
            ) : null}
          </h2>
          <p className="text-sm text-muted-foreground">Updates sent to you, newest first.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex rounded-lg border border-border p-0.5 text-xs font-semibold">
            {[
              { label: "All", value: false },
              { label: "Unread", value: true },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => switchFilter(option.value)}
                className={cn(
                  "cursor-pointer rounded-md px-3 py-1.5 transition-colors",
                  unreadOnly === option.value
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            disabled={unreadCount === 0 || markAllRead.isPending}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary-soft px-3 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck size={14} />
            Mark all read
          </button>
        </div>
      </div>

      {query.isLoading ? (
        <div className="p-5">
          <TableSkeleton rows={4} />
        </div>
      ) : query.error ? (
        <p className="px-5 py-6 text-sm text-danger">{getApiErrorMessage(query.error)}</p>
      ) : items.length === 0 ? (
        <EmptyState
          title={unreadOnly ? "No unread notifications" : "No notifications yet"}
          description="Leave, salary, announcements, holidays, reviews and other HR updates will show up here."
        />
      ) : (
        <div className="divide-y divide-border">
          {items.map((notification) => (
            <NotificationItem key={notification.id} notification={notification} onOpen={open} />
          ))}
        </div>
      )}

      {total > PAGE_SIZE ? (
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <span>
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="cursor-pointer rounded-md border border-border px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={!query.data?.hasMore}
              className="cursor-pointer rounded-md border border-border px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
