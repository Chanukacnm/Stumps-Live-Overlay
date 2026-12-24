"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminState } from "@/lib/admin";
import { applyPatch, type ConfigPatch } from "@/lib/config-schema";

const POLL_MS = 5_000;

async function call(path: string, method: string, body?: BodyInit): Promise<any> {
  const response = await fetch(path, { method, body, cache: "no-store" });
  if (response.status === 401) {
    window.location.assign("/login");
    throw new Error("Log in again");
  }
  const answer = await response.json().catch(() => ({ error: "The server did not answer correctly" }));
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

export function useAdmin() {
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const latest = useRef<AdminState | null>(null);
  const pending = useRef(0);
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  const accept = useCallback((next: AdminState) => {
    latest.current = next;
    setState(next);
  }, []);

  /** Sends changes one after another. Polls that started before a change are ignored. */
  const send = useCallback((path: string, method: string, body: object) => {
    pending.current += 1;
    const work = chain.current.then(async () => {
      try {
        const next = await call(path, method, JSON.stringify(body));
        setError("");
        if (pending.current === 1) accept(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save");
      } finally {
        pending.current -= 1;
      }
    });
    chain.current = work;
    return work;
  }, [accept]);

  const save = useCallback((patch: ConfigPatch) => {
    const old = latest.current;
    if (old) accept({ ...old, config: applyPatch(old.config, patch) });
    return send("/api/admin/config", "PATCH", patch);
  }, [accept, send]);

  const act = useCallback((action: { type: string; matchId?: string }) => send("/api/admin/action", "POST", action), [send]);

  const upload = useCallback(async (file: Blob): Promise<string | null> => {
    try {
      const { id } = await call("/api/admin/logo", "POST", file);
      setError("");
      return id;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not upload");
      return null;
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      const before = chain.current;
      if (document.visibilityState === "visible" && pending.current === 0) {
        try {
          const next = await call("/api/admin/state", "GET");
          if (!stopped && pending.current === 0 && before === chain.current) accept(next);
        } catch (e) {
          if (!stopped) setError(e instanceof Error ? e.message : "No connection");
        }
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    };
    // Load the newest settings at once when the admin comes back to this page.
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      void poll();
    };
    document.addEventListener("visibilitychange", wake);
    void poll();
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", wake);
      clearTimeout(timer);
    };
  }, [accept]);

  return { state, error, clearError: () => setError(""), latest, save, act, upload };
}

export type Admin = ReturnType<typeof useAdmin>;
