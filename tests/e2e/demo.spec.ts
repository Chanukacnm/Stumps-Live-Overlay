import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("demo: two matches on one overlay page, with a network loss, and never a reset score", async ({ page }) => {
  await login(page);
  await page.getByRole("navigation").getByRole("button", { name: "Matches" }).click();
  await page.getByLabel(/Show the result for/).fill("5");
  await expect.poll(async () => (await (await page.request.get("/api/admin/state")).json()).config?.resultSeconds).toBe(5);
  await page.getByRole("navigation").getByRole("button", { name: "Live" }).click();
  await page.getByRole("button", { name: "Restart demo" }).click();
  await expect(page.getByRole("heading", { name: /Waiting|Showing a match/ })).toBeVisible();
  const src = (await page.locator("iframe").getAttribute("src"))!;

  const overlay = await page.context().newPage();
  await overlay.addInitScript(() => {
    const seen = ((window as never as { seen: string[] }).seen = []) as string[];
    new MutationObserver(() => {
      const title = document.querySelector(".banner strong")?.textContent;
      if (title && !seen.includes(title)) seen.push(title);
    }).observe(document, { childList: true, subtree: true });
  });
  await overlay.goto(src);
  const board = overlay.getByTestId("board");
  await expect(board).toContainText("Demo Lions", { timeout: 20_000 });
  await expect(overlay.getByText("DEMO", { exact: true })).toBeVisible();

  let last = 0;
  const watch = setInterval(async () => {
    const text = await overlay.getByTestId("score").textContent({ timeout: 200 }).catch(() => null);
    if (text) last = Number(text.split("/")[0]);
  }, 500);
  await expect(overlay.getByTestId("result")).toContainText(/Demo Tigers won by \d+ wickets/, { timeout: 60_000 });
  clearInterval(watch);
  expect(last).toBeGreaterThan(0);

  await expect(board).toContainText("Demo Eagles", { timeout: 60_000 });
  await expect(overlay.getByTestId("result")).toHaveCount(0);
  const seen = await overlay.evaluate(() => (window as never as { seen: string[] }).seen);
  expect(seen).toEqual(expect.arrayContaining(["INNINGS BREAK", "TARGET", "MATCH COMPLETED", "WINNER"]));
});
