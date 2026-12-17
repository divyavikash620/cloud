import { test, expect, navigate, challenge, shot } from "./support";
test("native configuration, replay, comparison and history", async ({
  page,
}) => {
  await page.goto("/#/playground");
  await expect(page.getByText("Sample replay")).toBeVisible();
  await page.getByLabel("Requests", { exact: true }).fill("16");
  await page.getByText("Run simulation").click();
  await expect(page.getByText("Recorded run")).toBeVisible();
  await expect(page.getByText(/\/ 16$/)).toBeVisible();
  await page.getByTitle("Reset replay").click();
  await page.getByTitle("Step forward").click();
  const index = page.getByLabel("Event index");
  await expect(index).toHaveValue("1");
  await page.getByTitle("Step back").click();
  await expect(index).toHaveValue("0");
  await page.getByTitle("Play", { exact: true }).click();
  await expect(index).not.toHaveValue("0");
  await page.getByTitle("Pause").click();
  await page.getByText("Compare", { exact: true }).click();
  await expect(page.locator(".comparison .record")).toHaveCount(2);
  await expect(page.locator(".comparison")).toContainText("Same arrivals");
  await shot(page, "comparison");
  await page.keyboard.press("Escape");
  await navigate(page, "Experiments");
  await page.locator(".record").first().click();
  await page.getByText("View replay").click();
  await expect(page.getByLabel("Requests", { exact: true })).toHaveValue("16");
});
test("missing engine", async ({ page }) => {
  await page.route("**/capabilities", (r) =>
    r.fulfill({ json: { engineError: "Missing binary" } }),
  );
  await page.goto("/#/playground");
  await expect(page.getByText("Run simulation")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Missing binary");
  await expect(page.getByText("Sample replay")).toHaveCount(0);
  await shot(page, "engine-unavailable-fixture");
});
test("first five levels persist", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/");
  for (let i = 0; i < 5; i++) {
    await challenge(page, i);
    if (i === 0)
      await expect(page.getByText("Add", { exact: true })).toBeHidden();
    if (i === 1) {
      await page.getByText("Run simulation").click();
      await page.getByText("Validate run").click();
      await expect(page.getByRole("alert")).toContainText("Objective not met");
      await shot(page, "mission-failure");
      await page.getByLabel("Interval (ms)").fill("10");
      await expect(page.getByText("Validate run")).toBeDisabled();
      await navigate(page, "Playground");
      await page.goBack();
      await expect(page.getByLabel("Interval (ms)")).toHaveValue("10");
    }
    if (i === 1) await page.getByLabel("Interval (ms)").fill("0");
    if (i === 2) await page.getByText("Add", { exact: true }).click();
    if (i >= 3) await page.getByText("Weighted RR", { exact: true }).click();
    if (i === 4) await page.getByLabel("Routing weight").fill("3");
    await page.getByText("Run simulation").click();
    await page.getByText("Validate run").click();
    await expect(page.locator(".passed")).toBeVisible();
    if (i === 1) await shot(page, "debrief");
    await navigate(page, "Academy");
    if (i === 0) {
      await page.locator(".path button").first().click();
      await page.getByText("Replay mission").click();
      await expect(page.getByText("Make a prediction")).toBeVisible();
      await expect(page.locator(".passed")).toHaveCount(0);
      await navigate(page, "Academy");
    }
    await page.reload();
    await expect(page.locator(".path button").nth(i)).toContainText(
      "Completed",
    );
    await page.locator(".path button").nth(i).click();
    await expect(page.getByText("Replay mission")).toBeEnabled();
    if (i === 4) {
      await page.getByText("Replay mission").click();
      await expect(page.getByText("Make a prediction")).toBeVisible();
    }
  }
});
test("Docker unavailable leaves native simulation operational", async ({
  page,
}) => {
  await page.route("**/capabilities", (r) =>
    r.fulfill({ json: { engineError: "", dockerError: "Daemon unavailable" } }),
  );
  await page.goto("/#/playground");
  await expect(page.getByText("Sample replay")).toBeVisible();
  await navigate(page, "CloudLab");
  await expect(page.getByText("Start first server")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Docker unavailable");
  await shot(page, "docker-unavailable-fixture");
  const refreshed = page.waitForResponse("**/capabilities");
  await page.getByText("Recheck Docker", { exact: true }).click();
  await refreshed;
  await expect(page.getByText("Start first server")).toBeDisabled();
});
test("practical checkpoint and cleanup", async ({ page }) => {
  test.skip(
    process.env.TEST_DOCKER !== "1",
    "Requires explicit Docker opt-in and isolated application data",
  );
  test.setTimeout(240000);
  await page.goto("/#/playground");
  page.on("dialog", (d) => d.accept());
  await challenge(page, 5);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const state = (value: string) =>
    expect(page.locator(".operations .badge").first()).toHaveText(value, {
      timeout: 100000,
    });
  const started = page.waitForResponse((r) =>
    r.url().endsWith("/labs/balance/start"),
  );
  await button("Start load balancing").click();
  const id = (await (await started).json()).id;
  try {
    await state("READY");
    await button("Send requests").click();
    await expect(page.getByText("backend-b").first()).toBeVisible({
      timeout: 10000,
    });
    await shot(page, "active-lab");
    await button("Stop B").click();
    await state("DEGRADED");
    await page.waitForTimeout(1100);
    await button("Send requests").click();
    await expect(page.getByText(/with B stopped \(done\)/)).toBeVisible({
      timeout: 10000,
    });
    await button("Restart B").click();
    await state("READY");
    await page.waitForTimeout(2500);
    await button("Send requests").click();
    await button("Validate recovery").click();
    await expect(page.locator(".passed")).toContainText("Mission complete");
  } finally {
    await navigate(page, "CloudLab");
    await expect(page.locator(".lab-map code")).toHaveText("cf-" + id);
    await button("Stop & remove").click();
    await expect(page.getByText("Project removed")).toBeVisible({
      timeout: 100000,
    });
  }
});

test("progress reset can be cancelled and confirmed independently of history", async ({
  page,
}) => {
  await page.goto("/#/settings");
  const reset = page.getByRole("button", { name: "Reset progress" });
  await expect(reset).toBeEnabled();
  page.once("dialog", (dialog) => dialog.dismiss());
  await reset.click();
  await expect(reset).toBeEnabled();
  page.once("dialog", (dialog) => dialog.accept());
  await reset.click();
  await expect(page.getByText("Progress reset.")).toBeVisible();
  await navigate(page, "Academy");
  await expect(page.locator(".path li.locked")).toHaveCount(5);
  await navigate(page, "Experiments");
  await expect(page.getByText("View replay")).toBeVisible();
});
