import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const TABS = ["Live", "Matches", "Look", "Logos", "Setup"];

test("wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Admin password").fill("not-the-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Wrong password" })).toBeVisible();
});

test("the whole match day works on a phone, and the open overlay follows", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await login(page);

  for (const tab of TABS) {
    await page.getByRole("navigation").getByRole("button", { name: tab }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${tab} fits`).toBeLessThanOrEqual(390);
    const small = await page.locator("main button:visible, nav button").evaluateAll((all) => all.filter((b) => b.getBoundingClientRect().height < 43).map((b) => b.textContent));
    expect(small, `${tab} buttons are large enough`).toEqual([]);
    await page.screenshot({ path: info.outputPath(`${tab}.png`), fullPage: true });
  }
  const nav = (name: string) => page.getByRole("navigation").getByRole("button", { name }).click();

  await nav("Live");
  await page.getByRole("button", { name: "Copy portrait overlay URL" }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/\/overlay\/[a-f0-9]{32}\?layout=portrait$/);

  // The overlay is opened without any login, as PRISM does it.
  const viewer = await (await context.browser()!.newContext()).newPage();
  await viewer.goto(url);
  await expect(viewer.getByText("DEMO", { exact: true })).toBeVisible();
  let reloads = 0;
  viewer.on("load", () => { reloads += 1; });

  await page.getByRole("button", { name: "Hide scoreboard" }).click();
  await expect(viewer.getByTestId("board")).toHaveCount(0, { timeout: 10_000 });
  await page.getByRole("button", { name: "Show scoreboard" }).click();
  await expect(viewer.getByTestId("board")).toBeVisible({ timeout: 10_000 });

  await nav("Look");
  await page.getByLabel("Theme").selectOption("classic");
  await page.getByLabel("Position").selectOption("top");
  await page.getByLabel("Main colour").fill("#aa0000");
  await expect(viewer.locator(".theme-classic.at-top")).toBeVisible({ timeout: 10_000 });
  // Change the tab at once. The colour must still be saved.
  await nav("Logos");
  await expect(viewer.locator(".ov")).toHaveCSS("--primary", "#aa0000", { timeout: 10_000 });

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Logo for Tournament", { exact: true }).setInputFiles({ name: "cup.png", mimeType: "image/png", buffer: png });
  await expect(viewer.locator("img.cup")).toBeVisible({ timeout: 10_000 });
  expect(await viewer.locator("img.cup").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await page.getByLabel("Logo for Tournament", { exact: true }).setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("This file is not a picture that can be used.")).toBeVisible();
  await page.getByLabel("Sponsor name").fill("Corner Shop");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(viewer.getByTestId("sponsor")).toHaveText("Corner Shop", { timeout: 10_000 });

  await nav("Matches");
  await page.getByRole("button", { name: "Show Demo Eagles v Demo Sharks" }).click();
  await expect(page.getByRole("button", { name: "Back to automatic" })).toBeVisible();
  await expect(viewer.getByTestId("board")).toContainText("Demo Eagles", { timeout: 10_000 });

  await nav("Setup");
  await page.getByLabel("Source").selectOption("stumps");
  await expect(page.getByText("The Stumps API key is not set on the server.")).toBeVisible();
  await expect(viewer.getByTestId("board")).toHaveCount(0, { timeout: 10_000 });
  await page.getByLabel("Stumps club ID").fill("../bad");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "clubId" })).toBeVisible();
  await page.getByLabel("Source").selectOption("demo");

  // Settings are still there after a reload, and the overlay page was never reloaded.
  await page.reload();
  await nav("Look");
  await expect(page.getByLabel("Theme")).toHaveValue("classic");
  await nav("Live");
  await page.getByRole("button", { name: "Copy portrait overlay URL" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  expect(reloads).toBe(0);

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
});
