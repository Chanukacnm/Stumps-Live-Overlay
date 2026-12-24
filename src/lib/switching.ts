import type { MatchState, MatchSummary, Phase } from "./types";

export interface SwitchInput {
  tournamentId: string | null;
  autoSwitch: boolean;
  resultMs: number;
  matches: MatchSummary[];
  matchId: string | null;
  state: MatchState | null;
  resultSince: number | null;
  now: number;
}

export interface SwitchDecision {
  matchId: string | null;
  phase: Phase;
}

export function liveCandidates(matches: MatchSummary[], tournamentId: string | null, excludeId: string | null): MatchSummary[] {
  if (!tournamentId) return [];
  return matches.filter((m) => m.tournamentId === tournamentId && m.status === "in_progress" && m.matchId !== excludeId);
}

/** A match this late was probably cancelled or forgotten. */
const TOO_LATE_MS = 12 * 60 * 60_000;

/** The next scheduled match of the tournament, for the waiting screen. */
export function upNext(matches: MatchSummary[], tournamentId: string | null, now: number): MatchSummary | null {
  if (!tournamentId) return null;
  const time = (m: MatchSummary) => (m.startsAt ? Date.parse(m.startsAt) : Number.MAX_SAFE_INTEGER);
  return matches
    .filter((m) => m.tournamentId === tournamentId && m.status === "scheduled" && time(m) > now - TOO_LATE_MS)
    .sort((a, b) => time(a) - time(b))[0] ?? null;
}

/** Decides which match to show. It never leaves a match that is not completed. */
export function decideMatch(input: SwitchInput): SwitchDecision {
  const { matchId, state, now } = input;
  const shown = state && state.matchId === matchId ? state : null;

  if (matchId && shown?.status !== "completed") return { matchId, phase: "live" };
  if (matchId && now - (input.resultSince ?? now) < input.resultMs) return { matchId, phase: "result" };

  // From here there is no match, or its result was shown for long enough.
  if (!input.autoSwitch) return { matchId, phase: matchId ? "result" : "waiting" };
  const candidates = liveCandidates(input.matches, input.tournamentId, matchId);
  if (candidates.length === 1) return { matchId: candidates[0]!.matchId, phase: "live" };
  return { matchId, phase: candidates.length > 1 ? "choose" : "waiting" };
}
