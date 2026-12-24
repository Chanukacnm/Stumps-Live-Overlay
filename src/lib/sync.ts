import type { ChannelConfig } from "./config-schema";
import { createDemoProvider } from "./demo/provider";
import { DEMO_TOURNAMENT } from "./demo/script";
import { detectEvents } from "./events";
import type { Kv } from "./kv";
import { normalize } from "./normalize";
import { ProviderError, type MatchProvider } from "./provider";
import { loadChannel, runtimeKey, withLock } from "./store";
import { createStumpsProvider } from "./stumps/client";
import { decideMatch } from "./switching";
import type { MatchMeta, MatchState, Runtime, ScoreEvent } from "./types";

/** Calls a minute: about 21 during a match, 24 while a result is shown, 12 while waiting. The Stumps limit is 100. */
export const POLL_MS = 3_000;
const IDLE_POLL_MS = 5_000;
const ADMIN_GAP_MS = 2_000;
const LIST_WHILE_LIVE_MS = 60_000;
const LIST_WHILE_IDLE_MS = 5_000;
const META_RETRY_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;

export interface SyncDeps {
  kv: Kv;
  now: () => number;
  stumpsApiKey: string | null;
  demoStepMs: number;
  fetchFn?: typeof fetch;
}

export const activeTournament = (config: ChannelConfig) => (config.provider === "demo" ? DEMO_TOURNAMENT.id : config.tournamentId);

function providerFor(config: ChannelConfig, deps: SyncDeps, now: number): MatchProvider {
  if (config.provider === "demo") return createDemoProvider(config.demoStartedAt, deps.demoStepMs, now);
  if (!deps.stumpsApiKey) throw new ProviderError("not_configured", "STUMPS_API_KEY is not set on the server");
  return createStumpsProvider(deps.stumpsApiKey, deps.fetchFn);
}

/** Forgets the match on screen. Event numbers continue, so open overlays do not replay anything. */
function clearMatch(rt: Runtime): Runtime {
  return { ...rt, matchId: null, manual: false, phase: "waiting", resultSince: null, state: null, meta: null, metaTriedAt: 0, events: [] };
}

const sourceKeyOf = (config: ChannelConfig) =>
  [config.provider, config.clubId, config.tournamentId, config.provider === "demo" ? config.demoStartedAt : ""].join("|");

function applyAdminChanges(config: ChannelConfig, old: Runtime): Runtime {
  let rt = { ...old };
  const sourceKey = sourceKeyOf(config);
  if (rt.sourceKey !== sourceKey) {
    // Choosing another tournament of the same club keeps the match list.
    const sameList = config.provider === "stumps" && rt.sourceKey.startsWith(`stumps|${config.clubId}|`);
    rt = { ...clearMatch(rt), sourceKey, matches: sameList ? rt.matches : [], matchesAt: 0, error: null, failures: 0, retryAt: 0, eventIds: [] };
  }
  if (rt.appliedResetRev !== config.resetRev) {
    rt = { ...clearMatch(rt), appliedResetRev: config.resetRev, matchesAt: 0 };
  }
  if (rt.appliedSelectionRev !== config.selection.rev) {
    const { matchId, rev } = config.selection;
    if (matchId && matchId !== rt.matchId) rt = { ...clearMatch(rt), state: rt.state, matchId, manual: true, phase: "live" }; // The old score stays until the new match has loaded.
    else if (matchId) rt = { ...rt, manual: true, resultSince: null };
    else {
      // Back to automatic: keep the match only when it belongs to the chosen tournament.
      const tournamentId = activeTournament(config);
      const belongs = rt.matches.some((m) => m.matchId === rt.matchId && m.tournamentId === tournamentId);
      rt = belongs ? { ...rt, manual: false } : clearMatch(rt);
    }
    rt.appliedSelectionRev = rev;
  }
  if (rt.appliedRefreshRev !== config.refreshRev) {
    rt = { ...rt, appliedRefreshRev: config.refreshRev, matchesAt: 0 };
  }
  return rt;
}

const hasAdminChange = (config: ChannelConfig, rt: Runtime) =>
  rt.sourceKey !== sourceKeyOf(config) || rt.appliedSelectionRev !== config.selection.rev ||
  rt.appliedResetRev !== config.resetRev || rt.appliedRefreshRev !== config.refreshRev;

function isDue(config: ChannelConfig, rt: Runtime, now: number): boolean {
  if (config.provider === "stumps" && now < rt.rateLimitedUntil) return false;
  // An admin action skips the normal wait, but many quick presses must not use up the Stumps limit.
  if (hasAdminChange(config, rt)) return config.provider === "demo" || now - rt.lastAttemptAt >= ADMIN_GAP_MS;
  return now >= rt.retryAt && now - rt.lastAttemptAt >= (rt.phase === "live" ? POLL_MS : IDLE_POLL_MS);
}

function addEvents(rt: Runtime, events: ScoreEvent[], now: number): Runtime {
  const fresh = events.filter((e) => !rt.eventIds.includes(e.id));
  if (!fresh.length) return rt;
  const stored = fresh.map((e, i) => ({ ...e, seq: rt.seq + i + 1, at: now }));
  return {
    ...rt,
    seq: rt.seq + fresh.length,
    events: [...rt.events, ...stored].slice(-20),
    eventIds: [...rt.eventIds, ...fresh.map((e) => e.id)].slice(-200),
  };
}

const asProviderError = (error: unknown) =>
  error instanceof ProviderError ? error : new ProviderError("invalid_response", error instanceof Error ? error.message : "Unknown error");

async function findMeta(rt: Runtime, matchId: string, provider: MatchProvider, now: number): Promise<Pick<Runtime, "meta" | "metaTriedAt">> {
  const listed = rt.matches.find((m) => m.matchId === matchId);
  if (listed && listed.teams.length === 2) {
    const meta: MatchMeta = { title: listed.title, tournamentName: listed.tournamentName, teams: listed.teams };
    return { meta: { matchId, ...meta }, metaTriedAt: now };
  }
  const known = rt.meta?.matchId === matchId ? rt.meta : null;
  if (known || (rt.metaTriedAt && now - rt.metaTriedAt < META_RETRY_MS)) return { meta: known, metaTriedAt: rt.metaTriedAt };
  try {
    return { meta: { matchId, ...(await provider.meta(matchId)) }, metaTriedAt: now };
  } catch (error) {
    // A rate limit stops everything. For other errors the score must still be shown without the names.
    if (asProviderError(error).code === "rate_limited") throw error;
    return { meta: null, metaTriedAt: now };
  }
}

/** One sync step. It never throws for a source failure, and never removes a good score because of one. */
export async function tick(config: ChannelConfig, old: Runtime, deps: SyncDeps): Promise<Runtime> {
  const now = deps.now();
  let rt: Runtime = { ...applyAdminChanges(config, old), lastAttemptAt: now };
  const tournamentId = activeTournament(config);
  const fail = (error: unknown): Runtime => {
    const e = asProviderError(error);
    const failures = rt.failures + 1;
    const wait = Math.max(e.retryAfterMs ?? 0, Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** Math.min(failures - 1, 10)));
    const rateLimitedUntil = e.code === "rate_limited" ? now + wait : rt.rateLimitedUntil;
    return { ...rt, failures, retryAt: now + wait, rateLimitedUntil, error: { code: e.code, at: now } };
  };

  let provider: MatchProvider;
  try {
    provider = providerFor(config, deps, now);
  } catch (error) {
    return fail(error);
  }

  let listError: unknown = null;
  const clubId = config.provider === "demo" ? "demo" : config.clubId;
  const listEvery = rt.phase === "live" && rt.matchId ? LIST_WHILE_LIVE_MS : LIST_WHILE_IDLE_MS;
  if (clubId && now - rt.matchesAt >= listEvery) {
    try {
      rt = { ...rt, matches: await provider.listMatches(clubId), matchesAt: now };
    } catch (error) {
      if (asProviderError(error).code === "rate_limited") return fail(error);
      listError = error;
      rt = { ...rt, matchesAt: now };
    }
  }

  const decision = decideMatch({
    tournamentId, autoSwitch: config.autoSwitch, resultMs: config.resultSeconds * 1000, matches: rt.matches,
    matchId: rt.matchId, state: rt.state, resultSince: rt.resultSince, now,
  });
  const switched = decision.matchId !== rt.matchId;
  // The old result stays in `state` until the new match is loaded.
  if (switched) rt = { ...rt, matchId: decision.matchId, manual: false, resultSince: null };
  rt.phase = decision.phase;

  if (!rt.matchId) {
    return listError ? fail(listError) : { ...rt, failures: 0, retryAt: 0, error: null, lastSuccessAt: now };
  }

  try {
    const live = await provider.live(rt.matchId);
    if (live.matchId !== rt.matchId) throw new ProviderError("invalid_response", "Stumps sent a different match");
    rt = { ...rt, ...(await findMeta(rt, rt.matchId, provider, now)) };
    const previous = rt.state;
    const state: MatchState = normalize(live, rt.meta, previous, now);
    const wasPlaying = previous?.matchId === state.matchId && (previous.current?.balls ?? 0) > 6;
    if (wasPlaying && !state.current) throw new ProviderError("invalid_response", "The score disappeared from the live response");

    const events = detectEvents(previous, state);
    const justBegan = state.status === "in_progress" && (state.current === null || (state.current.inningsNo === 1 && state.current.balls <= 6));
    // `previous` is still the old match here, also when the first try to load this one failed.
    const isNewMatch = switched || (previous !== null && previous.matchId !== state.matchId);
    if (isNewMatch && !rt.manual && justBegan) events.unshift({ id: `${state.matchId}:MATCH_STARTED:1`, type: "MATCH_STARTED", detail: null });

    rt = addEvents({ ...rt, state, resultSince: state.status === "completed" ? rt.resultSince ?? now : null }, events, now);
    if (rt.phase === "live" || state.status !== "completed") rt.phase = state.status === "completed" ? "result" : "live";
    const error = listError ? { code: asProviderError(listError).code, at: now } : null;
    return { ...rt, failures: 0, retryAt: 0, error, lastSuccessAt: now };
  } catch (error) {
    return fail(error);
  }
}

/** Gives the channel, and refreshes it first when it is due and nobody else is doing it. */
export async function syncChannel(deps: SyncDeps, id: string) {
  const channel = await loadChannel(deps.kv, id);
  if (!channel || !isDue(channel.config, channel.runtime, deps.now())) return channel;
  const synced = await withLock(deps.kv, `sync:${id}`, async () => {
    const latest = await loadChannel(deps.kv, id);
    if (!latest || !isDue(latest.config, latest.runtime, deps.now())) return latest;
    const runtime = await tick(latest.config, latest.runtime, deps);
    await deps.kv.set(runtimeKey(id), runtime);
    return { config: latest.config, runtime };
  });
  return synced ?? channel;
}
