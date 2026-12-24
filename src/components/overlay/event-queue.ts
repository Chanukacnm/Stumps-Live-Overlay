import type { OverlayPayload } from "@/lib/payload";

export type OverlayEvent = OverlayPayload["events"][number];

const MAX_AGE_MS = 30_000;
const HEADLINE = new Set(["MATCH_STARTED", "INNINGS_BREAK", "TARGET", "MATCH_COMPLETED", "WINNER"]);
const MINOR = new Set(["OVER_COMPLETED", "WIDE", "NO_BALL"]);

/**
 * Finds events that this page has not seen. `seen` is null on the first answer: then nothing plays,
 * because everything in it is history.
 */
export function takeNew(seen: number | null, payload: Pick<OverlayPayload, "events" | "seq">): { seen: number; fresh: OverlayEvent[] } {
  if (seen === null || payload.seq < seen) return { seen: payload.seq, fresh: [] };
  return { seen: payload.seq, fresh: payload.events.filter((e) => e.seq > seen && e.ageMs < MAX_AGE_MS) };
}

/**
 * Adds events. The banner on screen (the first one) always finishes. Match events remove waiting ball events,
 * and small events are dropped when the queue is long, so the banner does not run late.
 */
export function enqueue(queue: OverlayEvent[], fresh: OverlayEvent[]): OverlayEvent[] {
  const all = [...queue, ...fresh];
  if (fresh.some((e) => HEADLINE.has(e.type))) return all.filter((e, i) => i === 0 || HEADLINE.has(e.type)).slice(0, 5);
  if (all.length <= 3) return all;
  return all.filter((e, i) => i === 0 || !MINOR.has(e.type)).slice(0, 5);
}
