import { test, expect, navigate, shot } from "./support";
import type { Page } from "@playwright/test";
import { differences } from "../src/experiments/Comparison";
import type { Scenario } from "../src/model";

async function widthCheck(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator("main button:visible, .topbar button:visible")
      .evaluateAll(
        (buttons) =>
          buttons.filter(
            (el) =>
              !el.textContent?.trim() &&
              !el.hasAttribute("aria-label") &&
              !el.hasAttribute("title"),
          ).length,
      ),
  ).toBe(0);
}
async function both(page: Page, name: string) {
  for (const theme of ["Light", "Dark"]) {
    await page
      .locator(".topbar")
      .getByTitle(theme + " theme")
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      theme.toLowerCase(),
    );
    await widthCheck(page);
    await shot(page, name + "-" + theme.toLowerCase());
  }
}
test("empty notebook, real progression gates and both themes on every screen", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByText("Start learning")).toBeVisible();
  await expect(page.locator(".systems").first()).not.toContainText("Checking");
  await both(page, "home");
  await page.getByText("Start learning").click();
  await expect(page.locator(".path li")).toHaveCount(6);
  await both(page, "academy");
  await page.locator(".path button").nth(1).click();
  await expect(page.locator(".preview button")).toBeDisabled();
  await expect(page.locator(".preview")).toContainText(
    "Requires The First Server",
  );
  await page.locator(".path button").first().click();
  await page.getByText("Start mission").click();
  await expect(page.getByText("Make a prediction")).toBeVisible();
  await both(page, "mission");
  await navigate(page, "CloudLab");
  await expect(page.getByText("Start first server")).toBeVisible();
  await both(page, "cloudlab");
  await navigate(page, "Settings");
  await both(page, "settings");
  await navigate(page, "Experiments");
  await expect(page.getByText("No recorded runs")).toBeVisible();
  await page.getByText("Open playground").click();
  await expect(page.getByText("Sample replay")).toBeVisible();
  await both(page, "playground");
  await page.getByText("Compare", { exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Only the routing policy changed",
  );
  await page.keyboard.press("Escape");
  await navigate(page, "Experiments");
  await expect(page.getByText("View replay")).toBeVisible();
  await page.getByLabel("Compare with").selectOption({ index: 1 });
  await expect(page.locator(".comparison")).toContainText("120 ms");
  await expect(page.locator(".comparison")).toContainText("448 ms");
  await both(page, "experiments");
  await page.locator(".comparison .record").first().click();
  await expect(page.getByText("Recorded run")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".history-list .record")).toHaveCount(2);
  await page.goForward();
  await expect(page.getByText("Recorded run")).toBeVisible();
});
test("system preference follows the device and theme changes retain drafts", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Open playground", { exact: true }).click();
  const count = page.getByLabel("Requests", { exact: true });
  await count.fill("37");
  const root = page.locator("html");
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(root).toHaveAttribute("data-theme", colorScheme);
  }
  await page.getByTitle("Dark theme").click();
  await navigate(page, "Home");
  await page.goBack();
  await expect(count).toHaveValue("37");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByTitle("System theme").click();
  await expect(root).toHaveAttribute("data-theme", "light");
});
test("viewport fit, one worker, six workers, maximum trace and request detail", async ({
  page,
}) => {
  test.setTimeout(75000);
  await page.goto("/#/playground");
  await expect(page.getByText("Sample replay")).toBeVisible();
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1280, 720],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await widthCheck(page);
    if (width >= 1280) {
      await expect(page.getByTitle("Step forward")).toBeInViewport();
      expect(
        await page.evaluate(() => document.documentElement.scrollHeight),
      ).toBe(height);
    }
    if (width === 390)
      await expect(page.locator(".worker").last()).toBeInViewport();
    if (width === 1280 || width === 768 || width === 390)
      await shot(page, "playground-" + width);
  }
  await navigate(page, "Home");
  await shot(page, "mobile-home");
  await widthCheck(page);
  await navigate(page, "Academy");
  await widthCheck(page);
  await shot(page, "mobile-academy");
  await page.setViewportSize({ width: 1440, height: 900 });
  await navigate(page, "Playground");
  await page.getByLabel("Scenario", { exact: true }).selectOption("burst");
  await expect(page.locator(".worker")).toHaveCount(1);
  await page
    .getByLabel("Arrival times (ms)")
    .fill(Array(500).fill(0).join(","));
  await page.getByLabel("Queue capacity", { exact: true }).fill("500");
  await page.getByText("Run simulation").click();
  const index = page.getByLabel("Event index");
  await expect(index).toHaveValue("2499");
  await page.getByTitle("Reset replay").click();
  await expect(page.locator(".figures")).toContainText("500 / 500");
  await expect(page.locator(".device.source")).toContainText("0 / 500 arrived");
  await page.getByRole("tab", { name: "Requests", exact: true }).click();
  await index.press("End");
  await expect(page.locator(".dock tbody tr")).toHaveCount(500);
  await index.press("Home");
  for (let i = 0; i < 6; i++) await page.getByTitle("Step forward").click();
  await expect(page.locator(".dock tbody tr").last()).toContainText("Queued");
  await expect(page.locator(".worker")).toContainText("Queue 1/500");
  await page.getByTitle("Play", { exact: true }).click();
  await expect(index).not.toHaveValue("6");
  await shot(page, "playing");
  await page.getByTitle("Pause").click();
  await page.getByLabel("Arrival times (ms)").fill("0,0,1,2,3,4,5,6,7,8,9,10");
  await page.getByLabel("Queue capacity", { exact: true }).fill("2");
  for (let i = 0; i < 5; i++)
    await page.getByText("Add", { exact: true }).click();
  await expect(page.getByText("Draft changed")).toBeVisible();
  await expect(page.locator(".worker")).toHaveCount(1);
  await page.getByText("Run simulation").click();
  await expect(page.locator(".worker")).toHaveCount(6);
  await page.getByTitle("Fit to view").click();
  for (const n of await page.locator(".worker").all())
    await expect(n).toBeInViewport();
  await shot(page, "six-servers");
  await page.getByText("Remove server").click();
  await page
    .getByRole("button", { name: "Inspect api-06" })
    .click({ timeout: 4000 });
  await expect(page.getByText(/absent from the draft/)).toBeVisible();
});
test("comparison checks arrival schedule and worker configuration", () => {
  const a: Scenario = {
    version: 1,
    policy: "roundRobin",
    traffic: { count: 3, intervalMs: 10 },
    servers: [{ id: "a", serviceMs: 10, capacity: 1, weight: 1 }],
  };
  const b: Scenario = {
    ...a,
    policy: "weighted",
    traffic: undefined,
    arrivals: [0, 10, 20],
  };
  expect(differences(a, b)).toEqual([]);
  expect(
    differences(a, {
      ...b,
      arrivals: [1, 10, 20],
      servers: [{ ...a.servers[0], weight: 4 }],
    }),
  ).toEqual(["arrival times or count", "weight"]);
});
