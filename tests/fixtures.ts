import type { LiveBall, LiveData } from "@/lib/stumps/schema";

/** Test data only. The shape follows the published Stumps v2 schema. */
export const ball = (runs = 0, extra: Partial<LiveBall> = {}): LiveBall => ({ ballNo: 1, runs, ballType: null, wicket: null, ...extra });
export const over = (...runs: number[]) => runs.map((r, i) => ball(r, { ballNo: i + 1 }));
export const out = (name = "Batter A") => ball(0, { wicket: { profileId: name, playerName: name, dismissal: "bowled" } });

export interface LiveOptions {
  id?: string;
  status?: LiveData["matchStatus"];
  result?: string | null;
  inningsNo?: number;
  runs?: number;
  wickets?: number;
  overs?: string;
  overNo?: number;
  balls?: LiveBall[];
  target?: number | null;
  fours?: number;
  sixes?: number;
}

/** A 4-over match in play. */
export function live(o: LiveOptions = {}): LiveData {
  const n = o.inningsNo ?? 1;
  const row = (no: number, last: boolean) => ({
    inningsNo: no, battingTeamId: `t${no}`, battingTeamName: `Team ${no}`,
    runs: last ? o.runs ?? 0 : 40, wickets: last ? o.wickets ?? 0 : 2, overs: last ? o.overs ?? "0.0" : "4.0",
  });
  const batter = (name: string, striker: boolean) => ({
    profileId: name, playerName: name, isOnStrike: striker, runs: 0, balls: 0,
    fours: striker ? o.fours ?? 0 : 0, sixes: striker ? o.sixes ?? 0 : 0,
  });
  return {
    matchId: o.id ?? "m1",
    matchStatus: o.status ?? "in_progress",
    matchResult: o.result ?? null,
    matchFormat: "club",
    totalOvers: 4,
    innings: Array.from({ length: n }, (_, i) => row(i + 1, i + 1 === n)),
    current: {
      inningsNo: n,
      superOver: null,
      target: o.target ?? null,
      batters: [batter("Batter A", true), batter("Batter B", false)],
      bowler: { profileId: "b", playerName: "Bowler", overs: "0.0", maidens: 0, runsConceded: 0, wickets: 0 },
      currentOver: o.balls ? { overNo: o.overNo ?? 1, balls: o.balls } : null,
    },
  };
}
