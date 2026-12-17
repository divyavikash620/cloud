import { test, expect } from "@playwright/test";
test("native configuration, replay, comparison and history", async ({
  page,
}) => {
  await page.goto("/");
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
  await page.getByText("History", { exact: true }).click();
  await page.locator(".record").first().click();
  await expect(page.getByLabel("Requests", { exact: true })).toHaveValue("16");
});
test("missing engine", async ({ page }) => {
  await page.route("**/capabilities", (r) =>
    r.fulfill({ json: { engineError: "Missing binary" } }),
  );
  await page.goto("/");
  await expect(page.getByText("Run simulation")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Missing binary");
});
test("first five levels persist", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Campaigns", { exact: true }).click();
  for (let i = 0; i < 5; i++) {
    await page.locator(".levels section").nth(i).getByRole("button").click();
    if (i === 1) await page.getByLabel("Interval (ms)").fill("0");
    if (i === 2) await page.getByText("Add", { exact: true }).click();
    if (i >= 3) await page.getByText("Weighted RR", { exact: true }).click();
    if (i === 4) await page.getByLabel("Routing weight").fill("3");
    await page.getByText("Run simulation").click();
    await page.getByText("Validate run").click();
    await expect(page.locator(".passed")).toBeVisible();
    await page.reload();
    await page.getByText("Campaigns", { exact: true }).click();
    await expect(page.locator(".levels section").nth(i)).toContainText(
      "Complete",
    );
  }
});
test("Docker unavailable leaves native simulation operational", async ({
  page,
}) => {
  await page.route("**/capabilities", (r) =>
    r.fulfill({ json: { engineError: "", dockerError: "Daemon unavailable" } }),
  );
  await page.goto("/");
  await expect(page.getByText("Sample replay")).toBeVisible();
  await page.getByText("CloudLab", { exact: true }).click();
  await expect(page.getByText("Start first server")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Docker unavailable");
});
test("practical checkpoint and cleanup", async ({ page }) => {
  test.skip(
    process.env.TEST_DOCKER !== "1",
    "Requires explicit Docker opt-in and isolated application data",
  );
  test.setTimeout(240000);
  await page.goto("/");
  await page.getByText("Campaigns", { exact: true }).click();
  await page.locator(".levels section").last().getByRole("button").click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const state = (value: string) =>
    expect(page.locator(".lab .badge").first()).toHaveText(value, {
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
    await expect(page.locator(".passed")).toContainText("Level complete");
  } finally {
    await expect(page.locator(".lab code")).toHaveText("cf-" + id);
    await button("Stop & remove").click();
    await expect(page.getByText("Project removed")).toBeVisible({
      timeout: 100000,
    });
  }
});
