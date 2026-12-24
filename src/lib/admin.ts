import "server-only";
import { cookies } from "next/headers";
import { isValidSession, SESSION_COOKIE } from "./auth";
import { HttpError, requireSameOrigin } from "./http";
import { serverDeps } from "./server";
import { getOrCreateChannelId } from "./store";
import { activeTournament, syncChannel } from "./sync";
import { liveCandidates } from "./switching";

export async function isLoggedIn(deps = serverDeps()): Promise<boolean> {
  return isValidSession(deps.kv, deps.env, (await cookies()).get(SESSION_COOKIE)?.value, deps.now());
}

/** Every admin route starts here. Nothing is read or written before this check. */
export async function requireAdmin(request: Request) {
  const deps = serverDeps();
  if (request.method !== "GET") requireSameOrigin(request);
  if (!(await isLoggedIn(deps))) throw new HttpError(401, "Log in first");
  return { deps, channelId: await getOrCreateChannelId(deps.kv, deps.now()) };
}

/** What the dashboard shows. It runs a sync when one is due, so it also works with no overlay open. */
export async function adminState({ deps, channelId }: Awaited<ReturnType<typeof requireAdmin>>) {
  const channel = await syncChannel(deps, channelId);
  if (!channel) throw new HttpError(404, "The channel is missing");
  const { config, runtime: rt } = channel;
  const tournamentId = activeTournament(config);
  return {
    channelId,
    now: deps.now(),
    stumpsKeySet: deps.stumpsApiKey !== null,
    config,
    tournamentId,
    matches: rt.matches,
    matchId: rt.matchId,
    manual: rt.manual,
    phase: rt.phase,
    title: rt.state?.matchId === rt.matchId ? rt.state?.title ?? null : null,
    otherLive: liveCandidates(rt.matches, tournamentId, rt.matchId).length,
    lastSuccessAt: rt.lastSuccessAt,
    retryAt: rt.retryAt,
    error: rt.error,
  };
}

export type AdminState = Awaited<ReturnType<typeof adminState>>;
