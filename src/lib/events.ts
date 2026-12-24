import { BALLS_PER_OVER } from "./cricket";
import { legalCount } from "./normalize";
import type { LiveBall } from "./stumps/schema";
import type { EventType, MatchState, OverLog, ScoreEvent } from "./types";

/** After a longer gap than this, balls are old news. Only the score is updated. */
export const MAX_GAP_MS = 60_000;

const sameBall = (a: LiveBall, b: LiveBall) =>
  a.ballNo === b.ballNo && a.runs === b.runs && a.ballType === b.ballType &&
  a.wicket?.profileId === b.wicket?.profileId && a.wicket?.dismissal === b.wicket?.dismissal;

const latestOver = (s: MatchState): OverLog | null => s.overs[s.overs.length - 1] ?? null;

interface NewBalls {
  over: OverLog;
  from: number;
}

/** The balls added since `prev`. Null when an older ball was changed or removed (a correction). */
function newBalls(prev: OverLog | null, next: OverLog): NewBalls | null {
  if (!prev) return { over: next, from: 0 };
  if (prev.inningsNo !== next.inningsNo) return next.inningsNo > prev.inningsNo ? { over: next, from: 0 } : null;
  if (next.overNo === prev.overNo + 1) return { over: next, from: 0 };
  if (next.overNo !== prev.overNo) return null;
  const isPrefix = prev.balls.length <= next.balls.length && prev.balls.every((b, i) => sameBall(b, next.balls[i]!));
  return isPrefix ? { over: next, from: prev.balls.length } : null;
}

/** How many boundaries the batters' own figures prove. A new batter counts from zero. */
function boundaryProof(prev: MatchState, next: MatchState, key: "fours" | "sixes"): number {
  const before = new Map(prev.current?.batters.map((b) => [b.id ?? b.name, b[key]]));
  const sameInnings = prev.current?.inningsNo === next.current?.inningsNo;
  return (next.current?.batters ?? []).reduce(
    (sum, b) => sum + Math.max(0, b[key] - (sameInnings ? before.get(b.id ?? b.name) ?? 0 : 0)), 0);
}

/**
 * Compares two states of the same match. Gives an empty list when there is nothing to compare with,
 * so a new or reconnected session never replays history.
 */
export function detectEvents(prev: MatchState | null, next: MatchState): ScoreEvent[] {
  if (!prev || prev.matchId !== next.matchId) return [];
  const events: ScoreEvent[] = [];
  const add = (type: EventType, key: string, detail: string | null = null) =>
    events.push({ id: `${next.matchId}:${type}:${key}`, type, detail });

  if (prev.status === "scheduled" && next.status === "in_progress") add("MATCH_STARTED", "1");

  const isRecent = next.fetchedAt - prev.fetchedAt <= MAX_GAP_MS;
  const prevOver = latestOver(prev);
  const nextOver = latestOver(next);
  const inningsMoved = !!prev.current && !!next.current && next.current.inningsNo > prev.current.inningsNo;

  if (isRecent && nextOver) {
    const added = newBalls(prevOver, nextOver);
    if (added) {
      const { over, from } = added;
      let fours = boundaryProof(prev, next, "fours");
      let sixes = boundaryProof(prev, next, "sixes");
      if (prevOver && prevOver.inningsNo === over.inningsNo && prevOver.overNo < over.overNo && legalCount(prevOver.balls) < BALLS_PER_OVER) {
        add("OVER_COMPLETED", `${over.inningsNo}.${prevOver.overNo}`, `End of over ${prevOver.overNo}`);
      }
      over.balls.slice(from).forEach((ball, n) => {
        const at = from + n;
        const key = `${over.inningsNo}.${over.overNo}.${at}.${ball.runs}.${ball.wicket?.profileId ?? ""}`;
        if (ball.wicket) add("WICKET", key, ball.wicket.playerName);
        else if (ball.ballType === "wide") add("WIDE", key);
        else if (ball.ballType?.startsWith("no_ball")) add("NO_BALL", key);
        else if (ball.ballType === null && ball.runs === 4 && fours-- > 0) add("FOUR", key);
        else if (ball.ballType === null && ball.runs === 6 && sixes-- > 0) add("SIX", key);
      });
      if (legalCount(over.balls) >= BALLS_PER_OVER && legalCount(over.balls.slice(0, from)) < BALLS_PER_OVER) {
        add("OVER_COMPLETED", `${over.inningsNo}.${over.overNo}`, `End of over ${over.overNo}`);
      }
    }
  }

  // After a long gap these are old news too, unless the new innings has not started yet.
  const isCurrent = next.status === "in_progress" && prev.status !== "completed" && (isRecent || next.current?.balls === 0);
  if (inningsMoved && isCurrent) add("INNINGS_BREAK", String(next.current!.inningsNo));
  if (next.current?.target && isCurrent && (inningsMoved || prev.current?.target == null)) {
    add("TARGET", `${next.current.inningsNo}.${next.current.target}`, String(next.current.target));
  }
  if (next.status === "completed") {
    if (prev.status !== "completed") add("MATCH_COMPLETED", "1");
    // The result text can come later than the completed status.
    const isNew = prev.status !== "completed" || prev.result !== next.result;
    if (isNew && next.result && /\bwon\b/i.test(next.result)) add("WINNER", next.result, next.result);
  }
  return events;
}
