import type { ChannelConfig } from "./config-schema";
import { activeTournament } from "./sync";
import { upNext } from "./switching";
import type { Runtime, TeamRef } from "./types";

/** The public answer. Every field is listed by hand, so nothing private can be added by accident. */
export function overlayPayload(config: ChannelConfig, rt: Runtime, now: number) {
  const { branding, look, animations } = config;
  const logoUrl = (id: string | null | undefined) => (id ? `/api/logo/${id}` : null);
  const team = (t: TeamRef) => ({ name: t.name, logo: logoUrl(t.id && Object.hasOwn(branding.teamLogos, t.id) ? branding.teamLogos[t.id] : null) });
  const tournamentId = activeTournament(config);
  const s = rt.matchId ? rt.state : null;
  const c = s?.current ?? null;
  const next = upNext(rt.matches, tournamentId, now);

  return {
    now,
    visible: config.visible,
    demo: config.provider === "demo",
    phase: rt.phase,
    tournament: s?.tournamentName ?? rt.matches.find((m) => m.tournamentId === tournamentId)?.tournamentName ?? null,
    match: s && {
      status: s.status,
      result: s.result,
      maxOvers: s.maxOvers,
      teams: s.teams.map(team),
      innings: s.innings.map((i) => ({ no: i.no, team: team(i.team), runs: i.runs, wickets: i.wickets, balls: i.balls })),
      current: c && {
        inningsNo: c.inningsNo,
        isSuperOver: c.isSuperOver,
        batting: team(c.batting),
        bowling: c.bowling && team(c.bowling),
        runs: c.runs,
        wickets: c.wickets,
        balls: c.balls,
        target: c.target,
        runsNeeded: c.runsNeeded,
        ballsRemaining: c.ballsRemaining,
        runRate: c.runRate,
        requiredRate: c.requiredRate,
        batters: c.batters.map((b) => ({ name: b.name, onStrike: b.onStrike, runs: b.runs, balls: b.balls })),
        bowler: c.bowler,
      },
      recentBalls: s.recentBalls.map((b) => ({ runs: b.runs, type: b.ballType, wicket: b.wicket !== null })),
      ageMs: now - s.fetchedAt,
    },
    upNext: next && { title: next.title, teams: next.teams.map(team), startsAt: next.startsAt },
    events: rt.events.map((e) => ({ seq: e.seq, type: e.type, detail: e.detail, ageMs: now - e.at })),
    seq: rt.seq,
    look,
    animations,
    tournamentLogo: logoUrl(branding.tournamentLogo),
    sponsors: branding.sponsors.map((sp) => ({ name: sp.name, logo: logoUrl(sp.logo) })),
    sponsorSeconds: branding.sponsorSeconds,
  };
}

export type OverlayPayload = ReturnType<typeof overlayPayload>;
