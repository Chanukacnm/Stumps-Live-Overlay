import { ballsRemaining, BALLS_PER_OVER, oversToBalls, requiredRate, runRate, runsNeeded } from "./cricket";
import type { ClubMatch, LiveBall, LiveData } from "./stumps/schema";
import type { MatchMeta, MatchState, MatchSummary, OverLog, TeamRef } from "./types";

const NOT_LEGAL = new Set(["wide", "no_ball", "no_ball_bye", "no_ball_leg_bye", "bonus", "retired_hurt", "undelivered", "other"]);
/** Entries that are not a delivery and have no wicket are not shown as balls. */
const NOT_A_DELIVERY = new Set(["bonus", "retired_hurt", "undelivered", "other"]);

export const isLegal = (ball: LiveBall) => ball.ballType === null || !NOT_LEGAL.has(ball.ballType);
export const legalCount = (balls: LiveBall[]) => balls.filter(isLegal).length;
const isShown = (ball: LiveBall) => ball.wicket !== null || ball.ballType === null || !NOT_A_DELIVERY.has(ball.ballType);

export function toSummary(match: ClubMatch): MatchSummary | null {
  if (!match.matchId) return null;
  return {
    matchId: match.matchId,
    title: match.matchTitle,
    tournamentId: match.tournamentId,
    tournamentName: match.tournamentName,
    status: match.matchStatus,
    result: match.matchResult,
    startsAt: match.matchDateTime,
    teams: match.teams.map((t) => ({ id: t.teamId, name: t.teamName })),
    scores: match.teams.map((t) => t.teamScore),
  };
}

function sameTeam(a: TeamRef, b: TeamRef): boolean {
  if (a.id !== null && b.id !== null) return a.id === b.id;
  return a.name !== null && b.name !== null && a.name.toLowerCase() === b.name.toLowerCase();
}

/** The other team, only when exactly one of the two teams is the batting team. */
function otherTeam(teams: TeamRef[], batting: TeamRef): TeamRef | null {
  if (teams.length !== 2) return null;
  const others = teams.filter((t) => !sameTeam(t, batting));
  return others.length === 1 ? others[0]! : null;
}

/** Adds the over we just received to the ones seen before. The new copy always replaces the old one. */
function mergeOvers(previous: OverLog[], latest: OverLog | null): OverLog[] {
  if (!latest) return [];
  const older = previous.filter((o) => o.inningsNo === latest.inningsNo && o.overNo < latest.overNo);
  return [...older, latest].slice(-3);
}

/** Last six deliveries. Stops at any over that we did not see completely. */
export function lastSix(overs: OverLog[]): LiveBall[] {
  let result: LiveBall[] = [];
  let next: OverLog | null = null;
  for (const over of [...overs].reverse()) {
    if (next && (over.overNo !== next.overNo - 1 || legalCount(over.balls) < BALLS_PER_OVER)) break;
    result = [...over.balls.filter(isShown), ...result];
    if (result.length >= 6) break;
    next = over;
  }
  return result.slice(-6);
}

export function normalize(live: LiveData, meta: MatchMeta | null, previous: MatchState | null, now: number): MatchState {
  const prev = previous?.matchId === live.matchId ? previous : null;
  const innings = live.innings.map((i) => ({
    no: i.inningsNo,
    team: { id: i.battingTeamId, name: i.battingTeamName },
    runs: i.runs,
    wickets: i.wickets,
    balls: oversToBalls(i.overs),
  }));

  // Prefer the match's own team list. Fall back to teams that have batted.
  const batted = innings.map((i) => i.team).filter((t, n, all) => all.findIndex((o) => sameTeam(o, t)) === n);
  const teams = meta?.teams.length === 2 ? meta.teams : batted;

  let current: MatchState["current"] = null;
  let overs: OverLog[] = [];
  if (live.current) {
    const c = live.current;
    const row = c.superOver
      ? {
          team: { id: c.superOver.battingTeamId, name: c.superOver.battingTeamName },
          runs: c.superOver.runs,
          wickets: c.superOver.wickets,
          balls: oversToBalls(c.superOver.overs),
        }
      : innings.find((i) => i.no === c.inningsNo);
    if (!row) {
      // Between innings the API already gives the next number, but lists that innings only after the scorer sets it up.
      // Until then the finished innings stays on screen. Any other missing innings is an error.
      const finished = innings[innings.length - 1];
      if (!finished || c.inningsNo <= finished.no) throw new Error(`Live response has no innings ${c.inningsNo}`);
      const between = { ...live, current: { ...c, inningsNo: finished.no, target: null, batters: [], bowler: null, currentOver: null } };
      const state = normalize(between, meta, previous, now);
      const seen = prev?.current?.inningsNo === finished.no ? prev.overs : [];
      return { ...state, overs: seen, recentBalls: lastSix(seen) };
    }

    // The API does not document how hundred-ball overs are counted here, so we do not calculate with them.
    const countsKnown = live.matchFormat !== "hundred_ball" || c.superOver !== null;
    const maxBalls = c.superOver ? BALLS_PER_OVER : live.totalOvers === null || !countsKnown ? null : live.totalOvers * BALLS_PER_OVER;
    const remaining = ballsRemaining(maxBalls, row.balls);
    const needed = runsNeeded(c.target, row.runs);
    current = {
      inningsNo: c.inningsNo,
      isSuperOver: c.superOver !== null,
      batting: row.team,
      bowling: otherTeam(teams, row.team),
      runs: row.runs,
      wickets: row.wickets,
      balls: row.balls,
      target: c.target,
      runsNeeded: needed,
      ballsRemaining: remaining,
      runRate: countsKnown ? runRate(row.runs, row.balls) : null,
      requiredRate: requiredRate(needed, remaining),
      batters: c.batters.map((b) => ({
        id: b.profileId, name: b.playerName, onStrike: b.isOnStrike, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes,
      })),
      bowler: c.bowler && { name: c.bowler.playerName, overs: c.bowler.overs, runs: c.bowler.runsConceded, wickets: c.bowler.wickets },
    };
    overs = mergeOvers(prev?.overs ?? [], c.currentOver && { inningsNo: c.inningsNo, ...c.currentOver });
  }

  return {
    matchId: live.matchId,
    title: meta?.title ?? null,
    tournamentName: meta?.tournamentName ?? null,
    teams,
    status: live.matchStatus,
    result: live.matchResult,
    maxOvers: live.totalOvers,
    innings,
    current,
    overs,
    recentBalls: lastSix(overs),
    fetchedAt: now,
  };
}
