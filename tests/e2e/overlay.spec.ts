import { expect, test, type Page } from "@playwright/test";
import { defaultConfig, FONTS, THEMES } from "../../src/lib/config-schema";
import { ball, live, out, over } from "../fixtures";
import { CHANNEL, event, payload, serve } from "./helpers";

const SIZES = { portrait: { width: 1080, height: 1920 }, landscape: { width: 1920, height: 1080 } } as const;
const chase = live({ inningsNo: 2, runs: 33, wickets: 1, overs: "3.2", overNo: 4, target: 41, balls: [...over(4), out(), ball(1, { ballType: "wide" }), ball(6)] });
const look = defaultConfig(0).look;

async function open(page: Page, layout: keyof typeof SIZES, size = SIZES[layout]) {
  await page.setViewportSize(size);
  await page.goto(`/overlay/${CHANNEL}?layout=${layout}`);
}

/** Reads the transparency of some points of a real screenshot. 0 is fully transparent. */
async function alphaAt(page: Page, points: [number, number][]) {
  const png = (await page.screenshot({ omitBackground: true })).toString("base64");
  return page.evaluate(async ({ png, points }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return points.map(([x, y]) => context.getImageData(x, y, 1, 1).data[3]);
  }, { png, points });
}

for (const layout of ["portrait", "landscape"] as const) {
  test(`${layout}: shows the score on a transparent page`, async ({ page }, info) => {
    await serve(page, payload(chase));
    await open(page, layout);
    await expect(page.getByTestId("score")).toHaveText("33/1");
    await expect(page.getByTestId("overs")).toHaveText("3.2");
    await expect(page.getByTestId("chase")).toHaveText("Target 41 · Need 8 from 4");
    await expect(page.getByTestId("balls").locator("span")).toHaveText(["4", "W", "wd", "6"]);
    await expect(page.getByText("v Team 1")).toBeVisible();

    const { width, height } = SIZES[layout];
    const box = (await page.getByTestId("board").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height / height).toBeLessThan(layout === "portrait" ? 0.25 : 0.27);
    expect(height - (box.y + box.height)).toBeCloseTo(height * (layout === "portrait" ? 0.22 : 0.05), -1);

    const middle = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)] as [number, number];
    const alphas = await alphaAt(page, [[2, 2], [width - 3, 2], [width / 2, height / 3], [2, height - 3], [width - 3, height - 3], middle]);
    expect(alphas.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(alphas[5]).toBeGreaterThan(200);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
    await expect(page.locator("button, a, nav, input, form")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`${layout}.png`), omitBackground: true });
  });
}

test("every theme and font keeps long names inside the board", async ({ page }) => {
  const names = ["The Very Long Name Cricket Club of the Northern District", "Another Extremely Long Team Name Eleven"];
  const box = await serve(page, payload(chase, {}, {}, names));
  for (const layout of ["portrait", "landscape"] as const) {
    await open(page, layout);
    for (const [i, theme] of THEMES.entries()) {
      box.current = payload({ ...chase, innings: chase.innings.map((r, n) => ({ ...r, battingTeamName: names[n]! })) }, { look: { ...look, theme, font: FONTS[i]!, scale: 1.05 } }, {}, names);
      await expect(page.locator(`.theme-${theme}`)).toBeVisible({ timeout: 8000 });
      const spill = await page.evaluate(() => {
        const board = document.querySelector(".board")!.getBoundingClientRect();
        return [...document.querySelectorAll(".board .runs, .board .overs, .board .chase, .board .rates, .board .ball, .board .label")]
          .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > board.right + 1 || r.left < board.left - 1 || r.bottom > board.bottom + 1); }).map((e) => e.className);
      });
      expect(spill, `${layout} ${theme}`).toEqual([]);
    }
  }
});

test("works in a small widget", async ({ page }) => {
  await serve(page, payload(chase));
  await open(page, "portrait", { width: 390, height: 844 } as never);
  const box = (await page.getByTestId("board").boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  await expect(page.getByTestId("score")).toBeVisible();
});

test("does not play old events, then plays a new one once", async ({ page }) => {
  const box = await serve(page, payload(chase, {}, { seq: 5, events: [event(4, "FOUR"), event(5, "SIX")] }));
  await open(page, "portrait");
  await expect(page.getByTestId("board")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId("banner")).toHaveCount(0);
  box.current = payload(chase, {}, { seq: 6, events: [event(5, "SIX"), event(6, "WICKET", "Batter Z")] });
  await expect(page.getByTestId("banner")).toHaveText("WICKETBatter Z");
  const calls = box.calls;
  await expect(page.getByTestId("banner")).toHaveCount(0, { timeout: 8000 });
  await expect.poll(() => box.calls, { timeout: 10_000 }).toBeGreaterThan(calls + 1);
  await expect(page.getByTestId("banner")).toHaveCount(0);
});

test("hidden means nothing on screen, and missed events are not played later", async ({ page }) => {
  const box = await serve(page, payload(chase));
  await open(page, "portrait");
  await expect(page.getByTestId("board")).toBeVisible();
  box.current = payload(chase, { visible: false }, { seq: 1, events: [event(1, "SIX")] });
  await expect(page.locator(".ov")).toHaveCount(0);
  const calls = box.calls;
  await expect.poll(() => box.calls, { timeout: 10_000 }).toBeGreaterThan(calls);
  box.current = payload(chase, {}, { seq: 1, events: [event(1, "SIX")] });
  await expect(page.getByTestId("board")).toBeVisible();
  await expect(page.getByTestId("banner")).toHaveCount(0);
});

test("shows no banner when animations are off", async ({ page }) => {
  const animations = { enabled: false, seconds: 3 };
  const box = await serve(page, payload(chase, { animations }));
  await open(page, "portrait");
  await expect(page.getByTestId("board")).toBeVisible();
  box.current = payload({ ...chase, innings: chase.innings.map((r) => ({ ...r, runs: 39 })) }, { animations }, { seq: 1, events: [event(1, "SIX")] });
  await expect(page.getByTestId("score")).toHaveText("39/1");
  await expect(page.getByTestId("banner")).toHaveCount(0);
});

test("keeps the score without a network, marks it as delayed, and recovers", async ({ page }) => {
  const box = await serve(page, payload(chase));
  await open(page, "portrait");
  await expect(page.getByTestId("score")).toHaveText("33/1");
  await expect(page.getByTestId("stale")).toHaveCount(0);
  box.current = "offline";
  await expect(page.getByTestId("stale")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("score")).toHaveText("33/1");
  box.current = payload({ ...chase, innings: chase.innings.map((r) => ({ ...r, runs: 37 })) });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("score")).toHaveText("37/1");
  await expect(page.getByTestId("stale")).toHaveCount(0);
});

test("missing values stay blank", async ({ page }) => {
  const bare = live({ balls: [] });
  bare.totalOvers = null;
  bare.current = { ...bare.current!, batters: [], bowler: null, currentOver: null };
  await serve(page, payload(bare, {}, {}, []));
  await open(page, "landscape");
  await expect(page.getByTestId("score")).toHaveText("0/0");
  await expect(page.getByTestId("board")).not.toContainText(/null|undefined|NaN|CRR|RRR|Target|v —/);
});

test("shows the result, the next match, and nothing when there is no data", async ({ page }) => {
  const box = await serve(page, payload(live({ inningsNo: 2, runs: 42, overs: "3.4", status: "completed", result: "Team 2 won by 8 wickets" }), {}, { phase: "result" }));
  await open(page, "portrait");
  await expect(page.getByTestId("result")).toHaveText("Team 2 won by 8 wickets");
  const next = { matchId: "m9", title: null, tournamentId: "cup", tournamentName: "City Cup", status: "scheduled" as const, result: null, startsAt: null, teams: [{ id: "a", name: "Reds" }, { id: "b", name: "Blues" }], scores: [] };
  box.current = payload(null, { tournamentId: "cup" }, { matches: [next] });
  await expect(page.getByText("Next match")).toBeVisible({ timeout: 8000 });
  await expect(page.getByTestId("board")).toContainText("RedsvBlues");
  box.current = payload(null);
  await expect(page.getByTestId("board")).toHaveCount(0, { timeout: 8000 });
});

test("sponsors change inside the board", async ({ page }) => {
  const branding = { ...defaultConfig(0).branding, sponsorSeconds: 3, sponsors: [{ name: "Sponsor One", logo: null }, { name: "Sponsor Two", logo: null }] };
  await serve(page, payload(chase, { branding }));
  await open(page, "landscape");
  await expect(page.getByTestId("sponsor")).toHaveText("Sponsor One");
  await expect(page.getByTestId("sponsor")).toHaveText("Sponsor Two", { timeout: 6000 });
});

test("a wrong address shows no overlay", async ({ page }) => {
  expect((await page.goto("/overlay/default"))!.status()).toBe(404);
});
