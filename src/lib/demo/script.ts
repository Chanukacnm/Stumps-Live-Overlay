/**
 * Simulated matches for demo mode. All names are invented and say "Demo".
 * The output has the same shape as the Stumps live response, so demo mode uses the same code as real matches.
 *
 * Script marks: 0-6 runs · 4r four all-run · wd wide · nb no-ball · b1/lb1 byes and leg byes
 *               W wicket · U undo the last entry · - nothing happens · X no network
 */
import type { LiveBall, LiveData } from "../stumps/schema";

export const DEMO_TOURNAMENT = { id: "demo-cup", name: "Demo Cup" };
const TOTAL_OVERS = 4;

interface DemoMatch {
  id: string;
  title: string;
  teams: [DemoTeam, DemoTeam];
  innings: [string, string];
}
interface DemoTeam {
  id: string;
  name: string;
  player: string;
}

const team = (word: string): DemoTeam => ({ id: `demo-${word.toLowerCase()}`, name: `Demo ${word}`, player: word.slice(0, -1) });

export const DEMO_MATCHES: DemoMatch[] = [
  {
    id: "demo-match-1",
    title: "Demo Match 1",
    teams: [team("Lions"), team("Tigers")],
    innings: [
      "1 0 4 wd 1 2 6   0 W 1 4r 1 nb 0   2 4 U - 6 0 1 1 lb1   X X X X X X X X   1 6 0 W 4 1",
      "1 4 0 1 6 0   wd 2 1 W 4 1 0   6 1 b1 4 0 1   nb 4 1 6 2 4",
    ],
  },
  {
    id: "demo-match-2",
    title: "Demo Match 2",
    teams: [team("Eagles"), team("Sharks")],
    innings: [
      "0 1 1 4 0 W   2 6 wd 1 0 1 1   4 0 0 1 2 1   1 W 6 0 1 4",
      "4 1 0 2 0 1   W 0 1 wd 4 1 1   0 2 W 1 0 1   1 0 W 1 2 0",
    ],
  },
];

export interface Frame {
  matches: Record<string, LiveData>;
  offline: boolean;
}

interface Batter { name: string; runs: number; balls: number; fours: number; sixes: number }
interface Side { runs: number; wickets: number; legal: number; next: number; atCrease: [Batter, Batter]; bowlers: Record<string, [balls: number, runs: number, wickets: number]>; over: LiveBall[]; overNo: number }

const newBatter = (t: DemoTeam, n: number): Batter => ({ name: `Demo ${t.player} ${n}`, runs: 0, balls: 0, fours: 0, sixes: 0 });
const newSide = (t: DemoTeam): Side => ({
  runs: 0, wickets: 0, legal: 0, next: 3, atCrease: [newBatter(t, 1), newBatter(t, 2)], bowlers: {}, over: [], overNo: 1,
});
const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

function play(side: Side, mark: string, batting: DemoTeam, bowling: DemoTeam): Side {
  const s = structuredClone(side);
  if (s.legal === s.overNo * 6) {
    s.overNo += 1;
    s.over = [];
    s.atCrease.reverse();
  }
  const striker = s.atCrease[0];
  const bowlerName = `Demo ${bowling.player} ${12 - s.overNo}`;
  const figures = (s.bowlers[bowlerName] ??= [0, 0, 0]);
  const extra = /^(wd|nb|lb|b)(\d?)$/.exec(mark);
  const kind = extra?.[1];
  const runs = kind ? Number(extra![2] || 1) : mark === "W" ? 0 : parseInt(mark, 10);
  const ballType = kind ? ({ wd: "wide", nb: "no_ball", lb: "leg_bye", b: "bye" } as const)[kind as "wd"] : null;
  const legal = ballType !== "wide" && ballType !== "no_ball";
  const ball: LiveBall = { ballNo: (s.legal % 6) + 1, runs, ballType, wicket: null };

  s.runs += runs;
  if (legal) {
    s.legal += 1;
    figures[0] += 1;
    striker.balls += 1;
  }
  if (kind !== "lb" && kind !== "b") figures[1] += runs;
  if (!kind) {
    striker.runs += runs;
    if (mark === "4") striker.fours += 1;
    if (mark === "6") striker.sixes += 1;
  }
  if (mark === "W") {
    ball.wicket = { profileId: striker.name, playerName: striker.name, dismissal: "bowled" };
    s.wickets += 1;
    figures[2] += 1;
    s.atCrease[0] = newBatter(batting, s.next++);
  }
  if (legal && runs % 2 === 1) s.atCrease.reverse();
  s.over.push(ball);
  return s;
}

function toLive(match: DemoMatch, sides: Side[], status: LiveData["matchStatus"], result: string | null): LiveData {
  const n = sides.length - 1;
  const side = sides[n];
  const batting = match.teams[n];
  const bowling = match.teams[1 - n];
  const started = side !== undefined && (n > 0 || side.over.length > 0);
  const bowlerName = side && bowling ? `Demo ${bowling.player} ${12 - side.overNo}` : "";
  const figures = side?.bowlers[bowlerName];
  return {
    matchId: match.id,
    matchStatus: status,
    matchResult: result,
    matchFormat: status === "scheduled" ? null : "club",
    totalOvers: status === "scheduled" ? null : TOTAL_OVERS,
    innings: started
      ? sides.map((s, i) => ({
          inningsNo: i + 1, battingTeamId: match.teams[i]!.id, battingTeamName: match.teams[i]!.name,
          runs: s.runs, wickets: s.wickets, overs: oversText(s.legal),
        }))
      : [],
    current: started && batting
      ? {
          inningsNo: n + 1,
          superOver: null,
          target: n === 1 && status === "in_progress" ? sides[0]!.runs + 1 : null,
          batters: side.atCrease.map((b, i) => ({ ...b, profileId: b.name, playerName: b.name, isOnStrike: i === 0 })),
          bowler: figures
            ? { profileId: bowlerName, playerName: bowlerName, overs: oversText(figures[0]), maidens: 0, runsConceded: figures[1], wickets: figures[2] }
            : null,
          currentOver: side.over.length ? { overNo: side.overNo, balls: side.over } : null,
        }
      : null,
  };
}

/** Plays one match and returns its state after every script mark. */
function matchFrames(match: DemoMatch): { live: LiveData; offline: boolean }[] {
  const frames: { live: LiveData; offline: boolean }[] = [];
  const done: Side[] = [];
  const push = (sides: Side[], offline = false) => frames.push({ live: toLive(match, sides, "in_progress", null), offline });
  match.innings.forEach((script, n) => {
    const batting = match.teams[n]!;
    const bowling = match.teams[1 - n]!;
    const history = [newSide(batting)];
    push([...done, history[0]!]);
    if (n > 0) push([...done, history[0]!]);
    for (const mark of script.trim().split(/\s+/)) {
      if (mark === "U") history.pop();
      else if (mark !== "X" && mark !== "-") history.push(play(history[history.length - 1]!, mark, batting, bowling));
      push([...done, history[history.length - 1]!], mark === "X");
      const chasing = done[0];
      if (chasing && history[history.length - 1]!.runs > chasing.runs) break;
    }
    done.push(history[history.length - 1]!);
  });
  const [first, second] = done as [Side, Side];
  const chased = second.runs > first.runs;
  const margin = chased ? 10 - second.wickets : first.runs - second.runs;
  const result = margin === 0 ? "Match tied"
    : `${match.teams[chased ? 1 : 0]!.name} won by ${margin} ${chased ? "wicket" : "run"}${margin === 1 ? "" : "s"}`;
  frames.push({ live: toLive(match, done, "completed", result), offline: false });
  return frames;
}

const LEAD_IN = 3;
const BREAK = 8;

/** The full demo, one frame per step: match 1, a break, then match 2. */
export const DEMO_FRAMES: Frame[] = (() => {
  const [one, two] = DEMO_MATCHES as [DemoMatch, DemoMatch];
  const first = matchFrames(one);
  const second = matchFrames(two);
  const before = (m: DemoMatch) => toLive(m, [], "scheduled", null);
  const frame = (a: LiveData, b: LiveData, offline = false): Frame => ({ matches: { [one.id]: a, [two.id]: b }, offline });
  const ended = first[first.length - 1]!.live;
  return [
    ...Array.from({ length: LEAD_IN }, () => frame(before(one), before(two))),
    ...first.map((f) => frame(f.live, before(two), f.offline)),
    ...Array.from({ length: BREAK }, () => frame(ended, before(two))),
    ...second.map((f) => frame(ended, f.live, f.offline)),
  ];
})();
