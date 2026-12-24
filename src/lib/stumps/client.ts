import { z } from "zod";
import { stumpsId } from "../config-schema";
import { toSummary } from "../normalize";
import { ProviderError, type MatchProvider } from "../provider";
import { clubMatchSchema, liveSchema, scorecardInfoSchema, squadSchema } from "./schema";

const BASE_URL = "https://api.stumpsapp.com";
const TIMEOUT_MS = 5_000;

function retryAfterMs(response: Response): number | null {
  const seconds = Number(response.headers.get("Retry-After"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 600) * 1000 : null;
}

function errorFor(response: Response): ProviderError {
  const wait = retryAfterMs(response);
  if (response.status === 401) return new ProviderError("invalid_api_key", "Stumps refused the API key", wait);
  if (response.status === 404) return new ProviderError("not_found", "Stumps has no such club or match", wait);
  if (response.status === 429) return new ProviderError("rate_limited", "Stumps rate limit reached", wait);
  return new ProviderError("upstream_error", `Stumps answered with status ${response.status}`, wait);
}

/** Read-only client for the four documented v2 endpoints. */
export function createStumpsProvider(apiKey: string, fetchFn: typeof fetch = fetch): MatchProvider {
  async function get<T>(kind: "clubs" | "matches", id: string, leaf: string, schema: z.ZodType<T>): Promise<T> {
    if (!stumpsId.safeParse(id).success) throw new ProviderError("not_found", "The ID has characters that are not allowed");
    let response: Response;
    let body: unknown;
    try {
      response = await fetchFn(`${BASE_URL}/v2/${kind}/${id}/${leaf}`, {
        headers: { apiKey, Accept: "application/json" },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status !== 200) throw errorFor(response);
      body = await response.json();
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (error instanceof SyntaxError) throw new ProviderError("invalid_response", "Stumps did not send valid JSON");
      if (error instanceof Error && error.name === "TimeoutError") throw new ProviderError("timeout", "Stumps did not answer in time");
      throw new ProviderError("network", "Could not reach Stumps");
    }
    const parsed = z.object({ success: z.literal(true), data: schema }).safeParse(body);
    if (!parsed.success) {
      const where = parsed.error.issues[0]?.path.join(".") ?? "";
      throw new ProviderError("invalid_response", `Stumps ${leaf} response is not valid at "${where}"`);
    }
    return parsed.data.data;
  }

  return {
    async listMatches(clubId) {
      const matches = await get("clubs", clubId, "matches", z.array(clubMatchSchema));
      return matches.map(toSummary).filter((m) => m !== null);
    },
    live: (matchId) => get("matches", matchId, "live", liveSchema),
    async meta(matchId) {
      const [card, squad] = await Promise.all([
        get("matches", matchId, "scorecard", scorecardInfoSchema),
        get("matches", matchId, "squad", squadSchema),
      ]);
      return {
        title: card.matchTitle,
        tournamentName: card.tournamentName,
        teams: squad.map((t) => ({ id: t.teamId, name: t.teamName })),
      };
    },
  };
}
