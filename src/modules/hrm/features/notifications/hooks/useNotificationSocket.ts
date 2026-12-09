import { useEffect } from "react";

import { Client } from "@stomp/stompjs";
import { useQueryClient } from "@tanstack/react-query";

import { env } from "@config/env";
import { useToast } from "@shared/components/feedback";

import { notificationKeys } from "./useNotifications";

import type { AppNotification } from "../types";

const SUBSCRIPTION = "/user/queue/notifications";

/** ws(s)://… URL of the backend STOMP endpoint. Dev goes through the Vite /hrm-api proxy. */
function socketUrl(): string {
  if (env.isDev) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}/hrm-api/ws`;
  }
  return `${env.apiUrl.replace(/^http/, "ws")}/ws`;
}

/**
 * Keeps one STOMP connection open while the user is signed in. Each pushed
 * notification refreshes the bell/list queries and shows a toast. The browser
 * sends the httpOnly ACCESS_TOKEN cookie with the handshake, so no token is
 * handled here.
 */
export function useNotificationSocket(enabled: boolean) {
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (!enabled) return;

    const client = new Client({
      brokerURL: socketUrl(),
      reconnectDelay: 5000,
      heartbeatIncoming: 25000,
      heartbeatOutgoing: 25000,
    });

    client.onConnect = () => {
      // Catch up on anything sent while we were disconnected.
      void qc.invalidateQueries({ queryKey: notificationKeys.all });
      client.subscribe(SUBSCRIPTION, (frame) => {
        try {
          const notification = JSON.parse(frame.body) as AppNotification;
          toast.info(notification.title, notification.message);
        } catch {
          // Ignore malformed frames; the refetch below still picks it up.
        }
        void qc.invalidateQueries({ queryKey: notificationKeys.all });
      });
    };

    client.activate();
    return () => {
      void client.deactivate();
    };
    // toast is stable for the provider's lifetime; reconnecting on its identity is not wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, qc]);
}
