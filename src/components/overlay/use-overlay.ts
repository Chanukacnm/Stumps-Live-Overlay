"use client";
import { useEffect, useState } from "react";
import type { OverlayPayload } from "@/lib/payload";

const POLL_MS = 3_000;
const MAX_WAIT_MS = 30_000;

/** Polls the score. One request at a time, longer waits after failures, and the last good answer is kept. */
export function useOverlay(channelId: string) {
  const [answer, setAnswer] = useState<{ data: OverlayPayload; receivedAt: number } | null>(null);

  useEffect(() => {
    let stopped = false;
    let busy = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController | null = null;

    const poll = async () => {
      if (busy || stopped) return;
      busy = true;
      clearTimeout(timer);
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 20_000);
      try {
        const response = await fetch(`/api/overlay/${channelId}`, { cache: "no-store", signal: request.signal });
        if (!response.ok) throw new Error(`Status ${response.status}`);
        const data = (await response.json()) as OverlayPayload;
        if (stopped) return;
        failures = 0;
        setAnswer({ data, receivedAt: Date.now() });
      } catch {
        failures += 1; // Keep the last score. The stale mark tells viewers when it is old.
      } finally {
        clearTimeout(timeout);
        busy = false;
        if (!stopped) timer = setTimeout(poll, Math.min(MAX_WAIT_MS, POLL_MS * 2 ** Math.min(failures, 5)));
      }
    };
    const wake = () => {
      if (document.visibilityState === "visible") void poll();
    };
    void poll();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      request?.abort();
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [channelId]);

  return answer;
}
