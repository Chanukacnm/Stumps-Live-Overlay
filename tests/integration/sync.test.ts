import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultConfig, type ChannelConfig } from "@/lib/config-schema";
import { DEMO_FRAMES } from "@/lib/demo/script";
import { MemoryKv } from "@/lib/kv";
import { overlayPayload } from "@/lib/payload";
import { configKey, emptyRuntime } from "@/lib/store";
import { syncChannel, type SyncDeps } from "@/lib/sync";
import type { LiveData } from "@/lib/stumps/schema";
import { live, over } from "../fixtures";

const ID = "a".repeat(32);
let now: number;
let kv: MemoryKv;
let calls: string[];
let api: { matches: { id: string; status: LiveData["matchStatus"]; cup?: string }[]; live: Record<string, LiveData>; fail: null | (() => Response | Promise<Response>) };

const reply = (data: unknown) => Response.json({ success: true, data });
const fetchFn = (async (url: string, init: RequestInit) => {
  const path = url.replace("https://api.stumpsapp.com/v2/", "");
  calls.push(path);
  expect(init).toMatchObject({ redirect: "manual", headers: { apiKey: "test-key" } });
  if (api.fail) return api.fail();
  if (path.startsWith("clubs/")) {
    return reply(api.matches.map((m) => ({
      matchId: m.id, matchTitle: m.id, matchFormat: "club", tournamentName: "Cup", tournamentId: m.cup ?? "cup", matchDateTime: null,
      matchStatus: m.status, matchResult: null, teams: [{ teamId: "t1", teamName: "Team 1", teamScore: null }, { teamId: "t2", teamName: "Team 2", teamScore: null }],
    })));
  }
  const id = path.split("/")[1]!;
  return api.live[id] ? reply(api.live[id]) : Response.json({ success: false, error: { code: "not_found" } }, { status: 404 });
}) as unknown as typeof fetch;

const deps = (): SyncDeps => ({ kv, now: () => now, stumpsApiKey: "test-key", demoStepMs: 4000, fetchFn });
const run = async (afterMs = 0) => {
  now += afterMs;
  return (await syncChannel(deps(), ID))!.runtime;
};
const setConfig = async (patch: Partial<ChannelConfig>) => {
  const old = (await kv.get<ChannelConfig>(configKey(ID))) ?? defaultConfig(now);
  await kv.set(configKey(ID), { ...old, ...patch });
};

beforeEach(async () => {
  now = 1_000_000;
  kv = new MemoryKv(() => now);
  calls = [];
  api = { matches: [{ id: "m1", status: "in_progress" }, { id: "m2", status: "scheduled" }], live: { m1: live({ runs: 12, overs: "1.2", overNo: 2, balls: over(1, 4) }) }, fail: null };
  await setConfig({ provider: "stumps", clubId: "club1", tournamentId: "cup" });
});

describe("live score", () => {
  it("finds the live match and shows its score", async () => {
    const rt = await run();
    expect(rt.state?.current).toMatchObject({ runs: 12, balls: 8, bowling: { name: "Team 2" } });
    expect(rt).toMatchObject({ phase: "live", matchId: "m1", error: null, events: [] });
  });

  it("many overlays at once make one call per interval", async () => {
    await Promise.all(Array.from({ length: 50 }, () => syncChannel(deps(), ID)));
    expect(calls).toEqual(["clubs/club1/matches", "matches/m1/live"]);
    now += 1000;
    await Promise.all(Array.from({ length: 50 }, () => syncChannel(deps(), ID)));
    expect(calls).toHaveLength(2);
  });

  it("stays far below 100 calls a minute", async () => {
    for (let i = 0; i < 60; i++) await run(1000);
    expect(calls.length).toBeLessThanOrEqual(23);
  });

  it("an unknown channel makes no call and writes nothing", async () => {
    expect(await syncChannel(deps(), "b".repeat(32))).toBeNull();
    expect(await syncChannel(deps(), "../config")).toBeNull();
    expect(calls).toEqual([]);
  });
});

describe("failures keep the last score", () => {
  const status = (code: number, headers = {}) => () => Response.json({ success: false, error: { code: "x" } }, { status: code, headers });
  it.each([
    ["rate_limited", status(429)], ["invalid_api_key", status(401)], ["not_found", status(404)], ["upstream_error", status(503)],
    ["upstream_error", () => new Response(null, { status: 302, headers: { Location: "https://example.com" } })],
    ["invalid_response", () => new Response("<html>")], ["invalid_response", () => reply({ matchId: "m1" })],
    ["network", () => Promise.reject(new TypeError("fetch failed"))],
    ["timeout", () => Promise.reject(new DOMException("late", "TimeoutError"))],
  ] as const)("%s", async (code, fail) => {
    await run();
    api.fail = fail as () => Response;
    const rt = await run(3000);
    expect(rt.error?.code).toBe(code);
    expect(rt.state?.current?.runs).toBe(12);
    api.fail = null;
    api.live.m1 = live({ runs: 16, overs: "1.3", overNo: 2, balls: over(1, 4, 4), fours: 1 });
    const back = await run(60_000);
    expect(back).toMatchObject({ error: null, failures: 0 });
    expect(back.state?.current?.runs).toBe(16);
  });

  it("waits for Retry-After, also when the admin presses refresh", async () => {
    await run();
    api.fail = status(429, { "Retry-After": "40" });
    await run(3000);
    const before = calls.length;
    await run(20_000);
    await setConfig({ refreshRev: 1 });
    await run(10_000);
    expect(calls).toHaveLength(before);
    api.fail = null;
    expect((await run(11_000)).error).toBeNull();
  });

  it("changing to demo and back does not skip Retry-After", async () => {
    await run();
    api.fail = status(429, { "Retry-After": "40" });
    await run(3000);
    const before = calls.length;
    await setConfig({ provider: "demo", demoStartedAt: now });
    await run(1000);
    await setConfig({ provider: "stumps" });
    await run(10_000);
    expect(calls).toHaveLength(before);
    api.fail = null;
    expect((await run(30_000)).state?.matchId).toBe("m1");
  });
  it("pressing refresh every second stays below the limit", async () => {
    for (let i = 1; i <= 60; i++) {
      await setConfig({ refreshRev: i });
      await run(1000);
    }
    expect(calls.length).toBeLessThan(70);
  });

  it("waits longer after each failure, up to 60 seconds", async () => {
    await run();
    api.fail = status(500);
    const waits: number[] = [];
    let rt = await run(3000);
    for (let i = 0; i < 7; i++) {
      waits.push(rt.retryAt - now);
      rt = await run(rt.retryAt - now);
    }
    expect(waits).toEqual([3000, 6000, 12_000, 24_000, 48_000, 60_000, 60_000]);
  });

  it("does not accept a match in play that suddenly has no score", async () => {
    await run();
    api.live.m1 = { ...live(), innings: [], current: null };
    const rt = await run(3000);
    expect(rt.error?.code).toBe("invalid_response");
    expect(rt.state?.current?.runs).toBe(12);
  });

  it("a missing API key is a clear error, and demo mode still works", async () => {
    expect((await syncChannel({ ...deps(), stumpsApiKey: null }, ID))!.runtime.error?.code).toBe("not_configured");
    await setConfig({ provider: "demo", demoStartedAt: now });
    expect((await syncChannel({ ...deps(), stumpsApiKey: null }, ID))!.runtime.error).toBeNull();
  });
});

describe("events", () => {
  it("are numbered once, also after an undo", async () => {
    await run();
    const four = live({ overNo: 2, overs: "1.3", balls: over(1, 4, 4), fours: 1 });
    const before = api.live.m1!;
    for (const state of [four, four, before, four]) {
      api.live.m1 = state;
      await run(3000);
    }
    const rt = await run();
    expect(rt.events.map((e) => [e.seq, e.type])).toEqual([[1, "FOUR"]]);
  });
});

describe("innings break", () => {
  it("keeps the final score until the next innings is set up, then shows it at once", async () => {
    await run();
    const end = live({ runs: 45, wickets: 2, overs: "4.0", overNo: 4, balls: over(1, 1, 1, 1, 1, 1) });
    api.live.m1 = { ...end, current: { ...end.current!, inningsNo: 2, batters: [], bowler: null, currentOver: null } };
    for (let i = 0; i < 20; i++) {
      const rt = await run(3000);
      expect(rt).toMatchObject({ error: null, state: { current: { inningsNo: 1, runs: 45, balls: 24 } } });
    }
    api.live.m1 = live({ inningsNo: 2, target: 46 });
    const rt = await run(3000);
    expect(rt.state?.current).toMatchObject({ inningsNo: 2, runs: 0, target: 46 });
    expect(rt.events.map((e) => e.type).slice(-2)).toEqual(["INNINGS_BREAK", "TARGET"]);
  });
});

describe("match switching", () => {
  it("a wrong match ID does not clear the score on screen", async () => {
    await run();
    await setConfig({ selection: { matchId: "wrong", rev: 1 } });
    expect(await run(2000)).toMatchObject({ error: { code: "not_found" }, state: { matchId: "m1", current: { runs: 12 } } });
  });
  it("plays MATCH STARTED also when the first try to load the match fails", async () => {
    await run();
    finish();
    await run(3000);
    delete api.live.m2;
    await run(20_000);
    api.live.m2 = live({ id: "m2" });
    expect((await run(3000)).events.at(-1)).toMatchObject({ type: "MATCH_STARTED" });
  });
  const finish = () => {
    api.live.m1 = live({ inningsNo: 2, status: "completed", result: "Team 2 won by 3 wickets" });
    api.live.m2 = live({ id: "m2" });
    api.matches = [{ id: "m1", status: "completed" }, { id: "m2", status: "in_progress" }];
  };

  it("result, then the next match, on the same channel", async () => {
    await run();
    finish();
    let rt = await run(3000);
    expect(rt).toMatchObject({ phase: "result", matchId: "m1" });
    expect(rt.events.map((e) => e.type)).toContain("WINNER");
    rt = await run(15_000);
    expect(rt).toMatchObject({ phase: "result", matchId: "m1" });
    rt = await run(5_000);
    expect(rt).toMatchObject({ phase: "live", matchId: "m2", state: { matchId: "m2" } });
    expect(rt.events.at(-1)?.type).toBe("MATCH_STARTED");
  });

  it("keeps the old result on screen until the next match has loaded", async () => {
    await run();
    finish();
    await run(3000);
    delete api.live.m2;
    const rt = await run(20_000);
    expect(rt).toMatchObject({ matchId: "m2", error: { code: "not_found" }, state: { matchId: "m1" } });
  });

  it("goes back to live when the scorer reopens the match", async () => {
    await run();
    const playing = api.live.m1!;
    finish();
    await run(3000);
    api.live.m1 = playing;
    expect(await run(5000)).toMatchObject({ phase: "live", matchId: "m1", resultSince: null });
  });

  it("asks when two matches are live, and follows the admin's choice", async () => {
    api.matches = [{ id: "m1", status: "in_progress" }, { id: "m2", status: "in_progress" }];
    api.live.m2 = live({ id: "m2" });
    expect(await run()).toMatchObject({ phase: "choose", matchId: null });
    await setConfig({ selection: { matchId: "m2", rev: 1 } });
    expect(await run(2000)).toMatchObject({ phase: "live", matchId: "m2", manual: true });
    expect(await run(3000)).toMatchObject({ matchId: "m2" });
  });

  it("never picks a match of another tournament", async () => {
    api.matches = [{ id: "m1", status: "in_progress", cup: "other" }];
    expect(await run()).toMatchObject({ phase: "waiting", matchId: null });
  });

  it("a match ID typed by hand works without a club, and loads the names once", async () => {
    await setConfig({ clubId: null, tournamentId: null, selection: { matchId: "m1", rev: 1 } });
    await run();
    await run(3000);
    expect(calls.filter((c) => c.endsWith("/squad"))).toHaveLength(1);
    expect((await run()).state?.current?.runs).toBe(12);
  });
});

describe("demo mode", () => {
  it("plays both matches with every kind of event, a correction and a network loss", async () => {
    await setConfig({ provider: "demo", demoStartedAt: now });
    const seen = new Set<string>();
    const errors = new Set<string>();
    const shown = new Set<string>();
    let lastRuns = 0;
    for (let i = 0; i < (DEMO_FRAMES.length * 4) / 3 + 20; i++) {
      const rt = await run(3000);
      rt.events.forEach((e) => seen.add(e.type));
      if (rt.error) {
        errors.add(rt.error.code);
        expect(rt.state?.current?.runs).toBe(lastRuns);
      }
      lastRuns = rt.state?.current?.runs ?? 0;
      if (rt.matchId) shown.add(rt.matchId);
    }
    expect([...seen].sort()).toEqual(["FOUR", "INNINGS_BREAK", "MATCH_COMPLETED", "MATCH_STARTED", "NO_BALL", "OVER_COMPLETED", "SIX", "TARGET", "WICKET", "WIDE", "WINNER"]);
    expect([...errors]).toEqual(["network"]);
    expect([...shown]).toEqual(["demo-match-1", "demo-match-2"]);
    expect(calls).toEqual([]);
  });
  it("is always marked as demo, and the public answer has no private data", async () => {
    const config = { ...defaultConfig(now), clubId: "private-club" };
    const text = JSON.stringify(overlayPayload(config, { ...emptyRuntime(), error: { code: "invalid_api_key", at: 1 } }, now));
    expect(JSON.parse(text).demo).toBe(true);
    expect(text).not.toMatch(/private-club|invalid_api_key|selection|sourceKey/);
  });
});

it("refuses IDs that could change the request path", async () => {
  const spy = vi.fn();
  const { createStumpsProvider } = await import("@/lib/stumps/client");
  const client = createStumpsProvider("k", spy as never);
  for (const id of ["../x", "a/b", "a?b", "a#b", "%2e", "a.b", ""]) await expect(client.live(id)).rejects.toThrow();
  expect(spy).not.toHaveBeenCalled();
});
