import { ProviderError, type MatchProvider } from "../provider";
import { DEMO_FRAMES, DEMO_MATCHES, DEMO_TOURNAMENT } from "./script";

/** Demo data source. The frame depends only on the time since the demo was started. */
export function createDemoProvider(startedAt: number, stepMs: number, now: number): MatchProvider {
  const index = Math.min(DEMO_FRAMES.length - 1, Math.max(0, Math.floor((now - startedAt) / stepMs)));
  const frame = DEMO_FRAMES[index]!;
  const online = () => {
    if (frame.offline) throw new ProviderError("network", "Demo: simulated network loss");
  };
  const teams = (m: (typeof DEMO_MATCHES)[number]) => m.teams.map((t) => ({ id: t.id, name: t.name }));
  return {
    async listMatches() {
      online();
      return DEMO_MATCHES.map((m, n) => {
        const live = frame.matches[m.id]!;
        return {
          matchId: m.id,
          title: m.title,
          tournamentId: DEMO_TOURNAMENT.id,
          tournamentName: DEMO_TOURNAMENT.name,
          status: live.matchStatus,
          result: live.matchResult,
          startsAt: new Date(startedAt + n * 600_000).toISOString(),
          teams: teams(m),
          scores: m.teams.map((_, i) => {
            const inn = live.innings[i];
            return inn ? `${inn.runs}-${inn.wickets} (${inn.overs})` : null;
          }),
        };
      });
    },
    async live(matchId) {
      online();
      const live = frame.matches[matchId];
      if (!live) throw new ProviderError("not_found", "Demo mode has no such match");
      return live;
    },
    async meta(matchId) {
      online();
      const match = DEMO_MATCHES.find((m) => m.id === matchId);
      if (!match) throw new ProviderError("not_found", "Demo mode has no such match");
      return { title: match.title, tournamentName: DEMO_TOURNAMENT.name, teams: teams(match) };
    },
  };
}
