import type { LiveBall, MatchStatus } from "./stumps/schema";

export interface TeamRef {
  id: string | null;
  name: string | null;
}

/** One entry of the match list, reduced to what we use. */
export interface MatchSummary {
  matchId: string;
  title: string | null;
  tournamentId: string | null;
  tournamentName: string | null;
  status: MatchStatus | null;
  result: string | null;
  startsAt: string | null;
  teams: TeamRef[];
  scores: (string | null)[];
}

/** Facts the live endpoint does not send. */
export interface MatchMeta {
  title: string | null;
  tournamentName: string | null;
  teams: TeamRef[];
}

export interface OverLog {
  inningsNo: number;
  overNo: number;
  balls: LiveBall[];
}

export interface InningsScore {
  no: number;
  team: TeamRef;
  runs: number;
  wickets: number;
  balls: number;
}

/** The one shape used by event detection and by the overlay. */
export interface MatchState {
  matchId: string;
  title: string | null;
  tournamentName: string | null;
  teams: TeamRef[];
  status: MatchStatus;
  result: string | null;
  maxOvers: number | null;
  innings: InningsScore[];
  /** The innings in play, or the super over in play. Null before the first ball. */
  current: {
    inningsNo: number;
    isSuperOver: boolean;
    batting: TeamRef;
    bowling: TeamRef | null;
    runs: number;
    wickets: number;
    balls: number;
    target: number | null;
    runsNeeded: number | null;
    ballsRemaining: number | null;
    runRate: number | null;
    requiredRate: number | null;
    batters: { id: string | null; name: string | null; onStrike: boolean; runs: number; balls: number; fours: number; sixes: number }[];
    bowler: { name: string | null; overs: string; runs: number; wickets: number } | null;
  } | null;
  /** Newest over last. At most three overs of the innings in play. */
  overs: OverLog[];
  recentBalls: LiveBall[];
  fetchedAt: number;
}

export type EventType =
  | "FOUR" | "SIX" | "WICKET" | "WIDE" | "NO_BALL" | "OVER_COMPLETED"
  | "INNINGS_BREAK" | "TARGET" | "MATCH_STARTED" | "MATCH_COMPLETED" | "WINNER";

export interface ScoreEvent {
  id: string;
  type: EventType;
  detail: string | null;
}

export interface StoredEvent extends ScoreEvent {
  seq: number;
  at: number;
}

/**
 * live: showing a match. result: match finished, result on screen.
 * waiting: nothing to show yet. choose: two or more live matches, the admin must pick.
 */
export type Phase = "live" | "result" | "waiting" | "choose";

export type SyncErrorCode =
  | "not_configured" | "invalid_api_key" | "not_found" | "rate_limited" | "upstream_error"
  | "timeout" | "network" | "invalid_response";

export interface Runtime {
  matches: MatchSummary[];
  matchesAt: number;
  matchId: string | null;
  /** True while matchId was picked by the admin. */
  manual: boolean;
  phase: Phase;
  resultSince: number | null;
  state: MatchState | null;
  meta: (MatchMeta & { matchId: string }) | null;
  metaTriedAt: number;
  events: StoredEvent[];
  eventIds: string[];
  seq: number;
  lastAttemptAt: number;
  lastSuccessAt: number;
  failures: number;
  retryAt: number;
  /** Stumps asked us to wait until this time. No admin action clears it. */
  rateLimitedUntil: number;
  error: { code: SyncErrorCode; at: number } | null;
  appliedSelectionRev: number;
  appliedResetRev: number;
  appliedRefreshRev: number;
  sourceKey: string;
}
