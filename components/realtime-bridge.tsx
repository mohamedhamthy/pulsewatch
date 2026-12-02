"use client";

import { useEffect } from "react";
import { io } from "socket.io-client";
import { realtimeEventNames } from "@/lib/realtime-types";

export function RealtimeBridge() {
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_REALTIME_URL;
    if (!url) {
      window.dispatchEvent(new CustomEvent("pulsewatch:realtime-status", { detail: { connected: false, configured: false } }));
      return;
    }
    const socket = io(url, {
      withCredentials: true,
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelayMax: 5000,
    });
    const setStatus = (connected: boolean) => {
      window.dispatchEvent(new CustomEvent("pulsewatch:realtime-status", { detail: { connected, configured: true } }));
    };
    const onConnect = () => setStatus(true);
    const onDisconnect = () => setStatus(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onDisconnect);
    for (const eventName of realtimeEventNames) {
      socket.on(eventName, (payload: unknown) => {
        window.dispatchEvent(new CustomEvent("pulsewatch:realtime", { detail: { eventName, payload } }));
      });
    }
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onDisconnect);
      socket.disconnect();
    };
  }, []);

  return null;
}
