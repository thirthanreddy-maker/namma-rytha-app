import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";

export type RealtimeStatus = "live-ws" | "live-sse" | "connecting" | "offline";

export function useRealtime(enabled: boolean, onAlert?: (event: { type: string; payload: Record<string, unknown> }) => void) {
  const [status, setStatus] = useState<RealtimeStatus>(enabled ? "connecting" : "offline");
  const utils = trpc.useUtils();

  useEffect(() => {
    if (!enabled) {
      setStatus("offline");
      return;
    }

    let closed = false;
    let ws: WebSocket | null = null;
    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const handleEvent = (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as { type: string; payload?: Record<string, unknown> };
        const payload = parsed.payload ?? {};
        switch (parsed.type) {
          case "sensor:reading":
          case "device:status":
            void utils.sensors.readings.invalidate();
            void utils.sensors.moistureHistory.invalidate();
            void utils.iot.devices.invalidate();
            void utils.iot.history.invalidate();
            break;
          case "notification:new":
            void utils.notifications.list.invalidate();
            void utils.notifications.unreadCount.invalidate();
            onAlert?.({ type: parsed.type, payload });
            break;
          case "irrigation:event":
            void utils.irrigationIntel.history.invalidate();
            void utils.irrigationIntel.schedules.invalidate();
            void utils.irrigationIntel.budgetPlan.invalidate();
            onAlert?.({ type: parsed.type, payload });
            break;
          case "community:post":
            void utils.community.feed.invalidate();
            break;
          case "announcement:published":
            void utils.announcements.feed.invalidate();
            break;
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    const connectSse = () => {
      if (closed) return;
      try {
        es = new EventSource("/api/realtime/stream", { withCredentials: true });
        es.onopen = () => {
          if (!closed) setStatus("live-sse");
        };
        es.onmessage = (e) => handleEvent(e.data);
        es.onerror = () => {
          es?.close();
          es = null;
          if (!closed) {
            setStatus("offline");
            reconnectTimer = window.setTimeout(connectWs, 8000);
          }
        };
      } catch {
        setStatus("offline");
      }
    };

    const connectWs = () => {
      if (closed) return;
      setStatus("connecting");
      try {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        let opened = false;
        ws.onopen = () => {
          opened = true;
          if (!closed) setStatus("live-ws");
        };
        ws.onmessage = (e) => handleEvent(String(e.data));
        ws.onerror = () => {
          ws?.close();
        };
        ws.onclose = () => {
          ws = null;
          if (closed) return;
          if (!opened) {
            connectSse();
          } else {
            setStatus("offline");
            reconnectTimer = window.setTimeout(connectWs, 5000);
          }
        };
      } catch {
        connectSse();
      }
    };

    connectWs();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
      es?.close();
    };
  }, [enabled]);

  return status;
}
