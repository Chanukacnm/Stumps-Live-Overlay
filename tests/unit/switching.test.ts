import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/normalize";
import { decideMatch, upNext, type SwitchInput } from "@/lib/switching";
import type { MatchSummary } from "@/lib/types";
import { live } from "../fixtures";

const match = (matchId: string, status: MatchSummary["status"], tournamentId = "cup", startsAt: string | null = null): MatchSummary => ({
  matchId, status, tournamentId, startsAt, title: null, tournamentName: null, result: null, teams: [], scores: [],
});
const finished = normalize(live({ status: "completed", result: "Team 1 won" }), null, null, 0);
const playing = normalize(live(), null, null, 0);
const input = (o: Partial<SwitchInput>): SwitchInput => ({
  tournamentId: "cup", autoSwitch: true, resultMs: 20_000, matches: [], matchId: null, state: null, resultSince: null, now: 100_000, ...o,
});

describe("automatic switching", () => {
  it("picks the only live match", () => {
    expect(decideMatch(input({ matches: [match("a", "completed"), match("b", "in_progress")] }))).toEqual({ matchId: "b", phase: "live" });
  });
  it("shows the result first, then the next live match", () => {
    const base = { matchId: "m1", state: finished, matches: [match("m1", "completed"), match("m2", "in_progress")] };
    expect(decideMatch(input({ ...base, resultSince: 90_000 }))).toEqual({ matchId: "m1", phase: "result" });
    expect(decideMatch(input({ ...base, resultSince: 80_000 }))).toEqual({ matchId: "m2", phase: "live" });
  });
  it("waits when no match is live", () => {
    expect(decideMatch(input({ matchId: "m1", state: finished, resultSince: 0 }))).toEqual({ matchId: "m1", phase: "waiting" });
  });
  it("asks the admin when two matches are live", () => {
    expect(decideMatch(input({ matches: [match("a", "in_progress"), match("b", "in_progress")] }))).toEqual({ matchId: null, phase: "choose" });
  });
  it("never leaves a match that is still being played", () => {
    expect(decideMatch(input({ matchId: "m1", state: playing, matches: [match("m2", "in_progress")] }))).toEqual({ matchId: "m1", phase: "live" });
  });
  it("ignores other tournaments, and does nothing without a tournament", () => {
    const matches = [match("x", "in_progress", "other")];
    expect(decideMatch(input({ matches })).matchId).toBeNull();
    expect(decideMatch(input({ matches, tournamentId: null })).matchId).toBeNull();
  });
  it("stays on the result when automatic switching is off", () => {
    expect(decideMatch(input({ autoSwitch: false, matchId: "m1", state: finished, resultSince: 0, matches: [match("m2", "in_progress")] })))
      .toEqual({ matchId: "m1", phase: "result" });
  });
});

it("finds the next scheduled match by time", () => {
  const list = [match("late", "scheduled", "cup", "2026-01-02T00:00:00Z"), match("soon", "scheduled", "cup", "2026-01-01T00:00:00Z"), match("x", "scheduled", "other", "2025-01-01T00:00:00Z")];
  expect(upNext(list, "cup", Date.parse("2025-12-31T00:00:00Z"))?.matchId).toBe("soon");
  expect(upNext(list, "cup", Date.parse("2026-01-01T20:00:00Z"))?.matchId, "a forgotten match is skipped").toBe("late");
});
