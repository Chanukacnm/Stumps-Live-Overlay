import { expect, type Page } from "@playwright/test";
import { defaultConfig, type ChannelConfig } from "../../src/lib/config-schema";
import { normalize } from "../../src/lib/normalize";
import { overlayPayload, type OverlayPayload } from "../../src/lib/payload";
import { emptyRuntime } from "../../src/lib/store";
import type { LiveData } from "../../src/lib/stumps/schema";
import type { Runtime, StoredEvent } from "../../src/lib/types";

export const CHANNEL = "0123456789abcdef0123456789abcdef";

/** Builds the answer of our own API with the real code, from a chosen live score. */
export function payload(live: LiveData | null, config: Partial<ChannelConfig> = {}, runtime: Partial<Runtime> = {}, teams = ["Team 1", "Team 2"]): OverlayPayload {
  const now = Date.now();
  const meta = { title: null, tournamentName: "City Cup", teams: teams.map((name, i) => ({ id: `t${i + 1}`, name })) };
  const state = live && normalize(live, meta, null, now);
  return overlayPayload({ ...defaultConfig(now), provider: "stumps", ...config },
    { ...emptyRuntime(), matchId: live?.matchId ?? null, phase: live ? "live" : "waiting", state, ...runtime }, now);
}

export const event = (seq: number, type: StoredEvent["type"], detail: string | null = null): StoredEvent => ({ id: String(seq), seq, type, detail, at: Date.now() });

/** Serves the given answers to the overlay page. Change `current` to change the score. */
export async function serve(page: Page, first: OverlayPayload) {
  const box = { current: first as OverlayPayload | "offline", calls: 0 };
  await page.route("**/api/overlay/*", (route) => {
    box.calls += 1;
    return box.current === "offline" ? route.abort() : route.fulfill({ json: box.current });
  });
  return box;
}

export async function login(page: Page) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Admin password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Overlay", exact: true })).toBeVisible();
}
