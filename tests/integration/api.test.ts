import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configSchema, defaultConfig } from "@/lib/config-schema";
import { MemoryKv } from "@/lib/kv";
import { makeTestSecrets } from "../test-env";

const jar = new Map<string, string>();
const cookieOptions: Record<string, unknown>[] = [];
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => { jar.set(name, value); cookieOptions.push(options); },
    delete: (name: string) => jar.delete(name),
  }),
}));

import { PATCH } from "@/app/api/admin/config/route";
import { POST as action } from "@/app/api/admin/action/route";
import { POST as upload } from "@/app/api/admin/logo/route";
import { GET as state } from "@/app/api/admin/state/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as logo } from "@/app/api/logo/[id]/route";
import { GET as overlay } from "@/app/api/overlay/[channelId]/route";
import { allowLogin, LOGIN_PER_ADDRESS } from "@/lib/rate-limit";

const secrets = makeTestSecrets();
const URL_BASE = "http://overlay.test";
const request = (path: string, method = "GET", body?: BodyInit, origin: string | null = URL_BASE) =>
  new Request(URL_BASE + path, { method, body, headers: { host: "overlay.test", ...(origin ? { origin } : {}) } });
const post = (body: unknown, origin?: string | null) => request("/x", "POST", JSON.stringify(body), origin);
const signIn = (password = secrets.password) => login(post({ password }));
const getOverlay = (channelId: string) => overlay(request("/x"), { params: Promise.resolve({ channelId }) });
const getLogo = (id: string) => logo(request("/x"), { params: Promise.resolve({ id }) });
const png = (size = 100) => Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(size)]);
const adminState = async () => (await state(request("/x"))).json();

beforeEach(() => {
  delete (globalThis as { __overlayKv?: unknown }).__overlayKv;
  jar.clear();
  for (const [k, v] of Object.entries(secrets.env)) vi.stubEnv(k, v);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("login", () => {
  it("every admin route needs a session", async () => {
    const answers = await Promise.all([
      state(request("/x")), PATCH(request("/x", "PATCH", "{}")), action(post({ type: "reset" })), upload(request("/x", "POST", png())), logout(post({})),
    ]);
    expect(answers.map((r) => r.status)).toEqual([401, 401, 401, 401, 401]);
  });
  it("works with the right password and sets a safe cookie", async () => {
    expect((await signIn("wrong")).status).toBe(401);
    expect((await state(request("/x"))).status).toBe(401);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_MEMORY_STORE", "true");
    expect((await signIn()).status).toBe(200);
    expect(cookieOptions.at(-1)).toMatchObject({ httpOnly: true, secure: true, sameSite: "strict" });
    expect((await state(request("/x"))).status).toBe(200);
  });
  it("refuses a changed or old cookie", async () => {
    await signIn();
    const good = jar.get("overlay_session")!;
    const [expires, epoch, signature] = good.split(".") as [string, string, string];
    for (const bad of [`${Number(expires) + 1}.${epoch}.${signature}`, `${expires}.${epoch}.${"A".repeat(43)}`, "", "a.b.c"]) {
      jar.set("overlay_session", bad);
      expect((await state(request("/x"))).status).toBe(401);
    }
    jar.set("overlay_session", good);
    vi.spyOn(Date, "now").mockReturnValue(Number(expires) + 1);
    expect((await state(request("/x"))).status).toBe(401);
  });
  it("logout and a password change end old sessions", async () => {
    await signIn();
    const old = jar.get("overlay_session")!;
    expect((await logout(post({}))).status).toBe(200);
    jar.set("overlay_session", old);
    expect((await state(request("/x"))).status).toBe(401);
    await signIn();
    vi.stubEnv("ADMIN_PASSWORD_HASH", makeTestSecrets().env.ADMIN_PASSWORD_HASH);
    expect((await state(request("/x"))).status).toBe(401);
  });
  it("refuses other origins", async () => {
    expect((await login(post({ password: secrets.password }, "https://evil.test"))).status).toBe(403);
    expect((await login(post({ password: secrets.password }, null))).status).toBe(403);
    await signIn();
    expect((await action(post({ type: "reset" }, "https://evil.test"))).status).toBe(403);
  });
  it("stops guessing, also with the right password after the limit", async () => {
    for (let i = 0; i < LOGIN_PER_ADDRESS; i++) expect((await signIn("wrong")).status).toBe(401);
    expect((await signIn()).status).toBe(429);
  });
  it("one address cannot use up the total limit", async () => {
    const kv = new MemoryKv();
    for (let i = 0; i < 150; i++) await allowLogin(kv, "bad");
    expect(await allowLogin(kv, "bad")).toBe(false);
    expect(await allowLogin(kv, "admin")).toBe(true);
  });
  it("answers 503 without details when a secret is missing", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    const answers = await Promise.all([signIn(), state(request("/x")), getOverlay("a".repeat(32))]);
    expect(answers.map((r) => r.status)).toEqual([503, 503, 503]);
    expect(await answers[0]!.text()).not.toContain("SESSION_SECRET");
  });
});

describe("settings and overlay", () => {
  beforeEach(async () => void (await signIn()));

  it("keeps one random channel ID, also after every kind of change", async () => {
    const { channelId } = await adminState();
    expect(channelId).toMatch(/^[a-f0-9]{32}$/);
    await PATCH(request("/x", "PATCH", JSON.stringify({ look: { theme: "classic", font: "serif", primary: "#112233", secondary: "#445566", scale: 1, opacity: 1, position: "top", align: "left", safePortrait: 10, safeLandscape: 0 } })));
    for (const type of ["reset", "restartDemo", "automatic", "refresh"]) expect((await action(post({ type }))).status).toBe(200);
    expect((await adminState()).channelId).toBe(channelId);
    const shown = await (await getOverlay(channelId)).json();
    expect(shown).toMatchObject({ demo: true, look: { theme: "classic", position: "top" } });
  });
  it("refuses unknown and unsafe values", async () => {
    const { config } = await adminState();
    for (const patch of [
      { selection: { matchId: "x", rev: 9 } }, { clubId: "../admin" }, { look: { ...config.look, primary: "red;}body{display:none" } },
      { look: { ...config.look, extra: 1 } }, { resultSeconds: 1 }, { branding: { ...config.branding, tournamentLogo: "https://evil.test/a.png" } },
    ]) expect((await PATCH(request("/x", "PATCH", JSON.stringify(patch)))).status, JSON.stringify(patch).slice(0, 60)).toBe(400);
    expect((await PATCH(request("/x", "PATCH", "{"))).status).toBe(400);
    expect((await adminState()).config).toEqual(config);
  });
  it("hides the scoreboard, and another change does not show it again", async () => {
    const { channelId } = await adminState();
    const shown = async () => (await (await getOverlay(channelId)).json()).visible;
    expect(await shown()).toBe(true);
    await PATCH(request("/x", "PATCH", JSON.stringify({ visible: false })));
    await PATCH(request("/x", "PATCH", JSON.stringify({ look: { scale: 0.7 } })));
    expect(await shown()).toBe(false);
    await PATCH(request("/x", "PATCH", JSON.stringify({ visible: true })));
    expect(await shown()).toBe(true);
  });
  it("settings from an older version stay visible", async () => {
    const { visible: _visible, ...old } = defaultConfig(0);
    expect(configSchema.parse(old).visible).toBe(true);
  });
  it("two admins changing different fields do not overwrite each other", async () => {
    await PATCH(request("/x", "PATCH", JSON.stringify({ look: { theme: "modern" } })));
    const answer = await PATCH(request("/x", "PATCH", JSON.stringify({ look: { scale: 0.8 }, animations: { enabled: false } })));
    expect((await answer.json()).config).toMatchObject({ look: { theme: "modern", scale: 0.8, font: "system" }, animations: { enabled: false, seconds: 3 } });
  });
  it("selects a match by hand and goes back to automatic", async () => {
    expect(await (await action(post({ type: "selectMatch", matchId: "demo-match-2" }))).json()).toMatchObject({ matchId: "demo-match-2", manual: true });
    expect(await (await action(post({ type: "automatic" }))).json()).toMatchObject({ manual: false });
  });
  it("says clearly that the Stumps key is missing", async () => {
    const answer = await PATCH(request("/x", "PATCH", JSON.stringify({ provider: "stumps", clubId: "abc" })));
    expect(await answer.json()).toMatchObject({ stumpsKeySet: false, error: { code: "not_configured" } });
  });
  it("never sends the Stumps key to the browser", async () => {
    vi.stubEnv("STUMPS_API_KEY", "secret-stumps-key");
    const { channelId } = await adminState();
    const texts = [await (await state(request("/x"))).text(), await (await getOverlay(channelId)).text()];
    expect(texts.join()).not.toContain("secret-stumps-key");
  });
  it("answers 404 for unknown channels", async () => {
    expect((await getOverlay("b".repeat(32))).status).toBe(404);
    expect((await getOverlay("default")).status).toBe(404);
  });
});

describe("logos", () => {
  beforeEach(async () => void (await signIn()));

  it("stores a real image and serves it safely", async () => {
    const answer = await upload(request("/x", "POST", png()));
    expect(answer.status).toBe(201);
    const image = await getLogo((await answer.json()).id);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await image.arrayBuffer()).byteLength).toBe(108);
  });
  it("refuses large files and other content", async () => {
    expect((await upload(request("/x", "POST", png(301 * 1024)))).status).toBe(413);
    expect((await upload(request("/x", "POST", "<svg xmlns='http://www.w3.org/2000/svg'/>"))).status).toBe(415);
  });
  it("cannot read other storage keys", async () => {
    for (const id of ["channel:default", "../config", "a".repeat(32)]) expect((await getLogo(id)).status).toBe(404);
  });
  it("removes unused logos when storage is full, but keeps the ones in use", async () => {
    const first = (await (await upload(request("/x", "POST", png()))).json()).id;
    const { config } = await adminState();
    await PATCH(request("/x", "PATCH", JSON.stringify({ branding: { ...config.branding, tournamentLogo: first } })));
    const second = (await (await upload(request("/x", "POST", png()))).json()).id;
    for (let i = 0; i < 60; i++) expect((await upload(request("/x", "POST", png()))).status).toBe(201);
    expect((await getLogo(first)).status).toBe(200);
    expect((await getLogo(second)).status).toBe(404);
  });
});
