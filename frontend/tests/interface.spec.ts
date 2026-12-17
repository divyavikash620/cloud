import { test, expect } from "@playwright/test";
test("theme persists through reload and keyboard server selection opens the matching settings", async ({
  page,
}) => {
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page
    .getByRole("button", { name: "Switch to light theme" })
    .press("Enter");
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(page.getByText("Sample replay")).toBeVisible();
  await page.getByRole("button", { name: "Inspect api-02" }).press("Enter");
  await expect(
    page.getByLabel("Service time (ms)", { exact: true }),
  ).toHaveValue("120");
  await page.getByTitle("Increase Service time (ms)").click();
  await expect(
    page.getByLabel("Service time (ms)", { exact: true }),
  ).toHaveValue("121");
  await expect(page.getByText(/Draft changed/)).toBeVisible();
  await page.getByTitle("Reset draft to loaded configuration").click();
  await expect(page.getByText(/Draft changed/)).toHaveCount(0);
  await page.getByTitle("Switch to dark theme").click();
  await expect(root).toHaveAttribute("data-theme", "dark");
});
test("zoom, seek and speed preserve the selected workload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Sample replay")).toBeVisible();
  await page.getByTitle("Zoom in").click();
  await expect(page.getByTitle("Reset zoom")).toHaveText("120%");
  await page.getByTitle("Reset zoom").click();
  await expect(page.getByTitle("Reset zoom")).toHaveText("100%");
  await page.getByLabel("Playback speed").selectOption("4");
  const first = page.locator(".events button").first();
  await first.press("ArrowDown");
  await expect(page.locator(".events button").nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Event index")).toHaveValue("44");
  await page.getByTitle("Seek to event 3", { exact: true }).click();
  await expect(page.getByLabel("Event index")).toHaveValue("3");
  await expect(page.getByLabel("Requests", { exact: true })).toHaveValue("24");
});
test("empty workload, validation errors and reverting explicit arrivals", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Scenario", { exact: true }).selectOption("burst");
  const arrivals = page.getByLabel("Arrival times (ms)");
  const baseline = await arrivals.inputValue();
  await arrivals.fill("20, 10");
  await page.getByText("Run simulation").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByTitle("Reset draft to loaded configuration").click();
  await expect(arrivals).toHaveValue(baseline);
  await arrivals.fill("");
  await page.getByText("Run simulation").click();
  await expect(page.getByText("Recorded run")).toBeVisible();
  await expect(page.getByText("No events to display.")).toBeVisible();
  await expect(page.getByTitle("Play", { exact: true })).toBeDisabled();
});
test("narrow screens keep navigation and controls in reach", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const name of ["Campaigns", "CloudLab", "History", "Playground"]) {
    await page.getByRole("navigation").getByText(name).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
  }
  await expect(
    page.getByRole("button", { name: "Run simulation" }),
  ).toBeVisible();
});
test("first server sends real requests, resets and removes only its project", async ({
  page,
}) => {
  test.skip(
    process.env.TEST_DOCKER !== "1",
    "Requires Docker opt-in and isolated test data",
  );
  test.setTimeout(240000);
  await page.goto("/");
  await page.getByRole("navigation").getByText("CloudLab").click();
  const start = page.waitForResponse((r) =>
    r.url().endsWith("/labs/first/start"),
  );
  await page.getByText("Start first server").click();
  const id = (await (await start).json()).id;
  try {
    await page
      .getByLabel("Request count")
      .selectOption("1", { timeout: 120000 });
    await page.getByRole("button", { name: "Send requests" }).click();
    await expect(page.getByRole("cell", { name: "backend-a" })).toBeVisible({
      timeout: 12000,
    });
    await page.getByText("Reset lab").click();
    await expect(page.getByRole("cell", { name: "backend-a" })).toHaveCount(0, {
      timeout: 30000,
    });
    // Reset clears samples immediately, while Compose can still be rebuilding.
    await expect(page.locator(".lab .badge")).toHaveText("READY", {
      timeout: 120000,
    });
    await expect(
      page.getByRole("button", { name: "Send requests" }),
    ).toBeEnabled();
  } finally {
    await expect(page.locator(".lab code")).toHaveText("cf-" + id);
    await page.getByText("Stop & remove").click();
    await expect(page.getByText("Project removed")).toBeVisible({
      timeout: 60000,
    });
  }
});
