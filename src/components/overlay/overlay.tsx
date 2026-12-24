"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Board } from "./board";
import { enqueue, takeNew, type OverlayEvent } from "./event-queue";
import { useOverlay } from "./use-overlay";

const STALE_MS = 20_000;

const TITLES: Record<OverlayEvent["type"], string> = {
  FOUR: "FOUR", SIX: "SIX", WICKET: "WICKET", WIDE: "WIDE", NO_BALL: "NO BALL", OVER_COMPLETED: "OVER", INNINGS_BREAK: "INNINGS BREAK",
  TARGET: "TARGET", MATCH_STARTED: "MATCH STARTED", MATCH_COMPLETED: "MATCH COMPLETED", WINNER: "WINNER",
};

/** Black or white text, whichever is easier to read on the colour. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  // 0.179 is where black and white text have the same WCAG contrast.
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? "#0b0f19" : "#ffffff";
}

export function Overlay({ channelId, layout }: { channelId: string; layout: "portrait" | "landscape" }) {
  const answer = useOverlay(channelId);
  const [queue, setQueue] = useState<OverlayEvent[]>([]);
  const [now, setNow] = useState(0);
  const seen = useRef<number | null>(null);

  useEffect(() => {
    if (!answer) return;
    const result = takeNew(seen.current, answer.data);
    seen.current = result.seen;
    // Events that happen while hidden are not played later.
    if (!answer.data.animations.enabled || !answer.data.visible) setQueue([]);
    else if (result.fresh.length) setQueue((q) => enqueue(q, result.fresh));
  }, [answer]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2_000);
    return () => clearInterval(timer);
  }, []);

  const event = queue[0];
  const seconds = answer?.data.animations.seconds ?? 3;
  useEffect(() => {
    if (!event) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), seconds * 1000);
    return () => clearTimeout(timer);
  }, [event, seconds]);

  if (!answer || !answer.data.visible) return null;
  const { data, receivedAt } = answer;
  const { look } = data;
  const age = (data.match?.ageMs ?? 0) + Math.max(0, now - receivedAt);
  const stale = data.phase === "live" && data.match !== null && age > STALE_MS;
  const style = {
    "--primary": look.primary, "--on-primary": textOn(look.primary), "--secondary": look.secondary, "--on-secondary": textOn(look.secondary),
    "--scale": look.scale, "--opacity": look.opacity, "--safe": `${layout === "portrait" ? look.safePortrait : look.safeLandscape}vh`,
    "--seconds": `${seconds}s`,
  } as CSSProperties;

  return (
    <main className={`ov ${layout} theme-${look.theme} font-${look.font} at-${look.position} to-${look.align}`} style={style}>
      <div className="stack">
        {event && (
          <div key={event.seq} className={`banner is-${event.type.toLowerCase()}`} data-testid="banner">
            <strong>{TITLES[event.type]}</strong>
            {event.detail && <span>{event.detail}</span>}
          </div>
        )}
        <Board data={data} stale={stale} />
      </div>
    </main>
  );
}
