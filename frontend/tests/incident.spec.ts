import { test, expect, navigate, shot } from "./support";
import type { Page } from "@playwright/test";
import { traceAt, type Run, type IncidentScenario } from "../src/model";
import { incidents, delay } from "../src/simulation/incidents";
import { differences } from "../src/experiments/Comparison";
async function open(page: Page, name = "incident") {
  await page.goto("/#/playground");
  await expect(page.getByText("Sample replay")).toBeVisible();
  await page.getByLabel("Scenario", { exact: true }).selectOption(name);
}
test("configure faults, guard removed targets and restore an incident comparison", async ({
  page,
}) => {
  await open(page);
  const run = page.getByText("Run simulation");
  const probes = page.getByLabel("Periodic probes");
  await page.getByLabel("Probe interval (ms)").fill("1");
  await expect(run).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("200 probe rounds");
  await probes.uncheck();
  await expect(page.getByLabel("Probe interval (ms)")).toBeDisabled();
  await probes.check();
  await page.getByLabel("Probe interval (ms)").fill("20");
  await page.getByText("Add change").click();
  await page.getByLabel("Time 3 (ms)").fill("210");
  await expect(run).toBeDisabled();
  await page.getByLabel("Time 3 (ms)").fill("300");
  await page.getByLabel("Action for change 3").selectOption("up");
  await expect(run).toBeDisabled();
  await page.getByLabel("Server for change 3").selectOption("A");
  await page.getByLabel("Action for change 3").selectOption("down");
  await expect(run).toBeEnabled();
  await page.getByTitle("Remove change 3").click();
  await page.getByText("Compare", { exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Only health checks changed",
  );
  await expect(page.getByRole("dialog")).toContainText("75%");
  await shot(page, "incident-comparison");
  await page.keyboard.press("Escape");
  await page
    .getByRole("group", { name: "Server settings" })
    .getByText("B")
    .click();
  await page.getByText("Remove server").click();
  await expect(page.getByRole("alert")).toContainText("Restore B");
  await expect(run).toBeDisabled();
  await page.getByRole("button", { name: /Inspect B,/ }).click();
  await expect(page.getByText(/absent from the draft/)).toBeVisible();
  await navigate(page, "Experiments");
  await page.getByLabel("Compare with").selectOption({ index: 1 });
  await expect(page.locator(".comparison")).toContainText(
    "Only health checks changed",
  );
  page.on("dialog", (d) => d.accept());
  await page.locator(".comparison .record").first().click();
  await expect(probes).not.toBeChecked();
  await expect(page.getByLabel("Time 2 (ms)")).toHaveValue("210");
  await page.getByLabel("Routing policy").selectOption("leastOutstanding");
  await expect(page.locator(".device.router")).toContainText("Round robin");
  await run.click();
  await expect(page.locator(".device.router")).toContainText(
    "Least outstanding requests",
  );
});
test("seek through all four physical and routing states using the keyboard", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.getByText("Run simulation").press("Enter");
  await expect(page.getByText("Recorded run")).toBeVisible();
  await page.getByTitle("Reset replay").press("Enter");
  const b = page.locator(".worker").last();
  await expect(b).toContainText("Up · Eligible");
  await shot(page, "incident-normal");
  for (const [i, state, name] of [
    [0, "Down · Eligible", "undetected"],
    [1, "Down · Ineligible", "detected"],
    [2, "Up · Ineligible", "recovering"],
    [3, "Up · Eligible", "recovered"],
  ] as const) {
    await page.getByTitle(i % 2 ? "Dark theme" : "Light theme").press("Enter");
    await page.locator(".changes button").nth(i).press("Enter");
    await expect(b).toContainText(state);
    await shot(page, "incident-" + name);
  }
  await page.locator(".changes button").nth(2).press("Enter");
  await page.getByTitle("Step back").press("Enter");
  await expect(b).toContainText("Down · Ineligible");
  await page.locator(".changes button").first().press("Enter");
  await page.getByTitle("Step back").press("Enter");
  await expect(b).toContainText("Up · Eligible");
  await page.getByRole("tab", { name: "Incidents" }).press("Enter");
  await page.getByRole("button", { name: "Excluded · 80 ms" }).press("Enter");
  await expect(page.locator(".incident-list")).toContainText(
    "Recovery delay · 30 ms",
  );
  await shot(page, "incident-timeline");
  await page.getByRole("tab", { name: "Event trace" }).press("Enter");
  await page.getByLabel("Filter events").selectOption("Probes");
  await page.locator(".events button").first().press("Enter");
  await expect(page.locator(".step")).toContainText("Probe passed");
  for (const theme of ["Light", "Dark"]) {
    await page.getByTitle(theme + " theme").press("Enter");
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1366, 768],
      [1280, 720],
      [768, 1024],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      if (width >= 1280)
        await expect(page.getByTitle("Step forward")).toBeInViewport();
      const strip = page.locator(".changes");
      await expect
        .poll(() =>
          strip.evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth &&
              el.scrollHeight <= el.clientHeight,
          ),
        )
        .toBe(true);
      await shot(page, "incident-" + width + "-" + theme.toLowerCase());
    }
  }
});
test("crash groups preserve ownership until each loss and classify unassigned requests", async ({
  page,
}) => {
  await open(page, "crash");
  const response = page.waitForResponse("**/simulations");
  await page.getByText("Run simulation").click();
  const run = (await (await response).json()) as Run;
  const events = run.result.events;
  const down = events.findIndex((e) => e.type === "SERVER_DOWN");
  for (let i = events.length; i >= 0; --i) {
    const snap = traceAt(run.scenario, events, i),
      a = snap.nodes[0];
    expect(snap.requests.length).toBe(snap.arrived);
    expect(
      snap.requests.filter((r) => r.state === "Queued").map((r) => r.id),
    ).toEqual(snap.waiting.get("A"));
    expect(a.active).toEqual(
      snap.requests.find((r) => r.state === "Processing")?.id ?? 0,
    );
    if (i > down && i <= down + 3)
      expect([a.up, a.active, a.queue]).toEqual([
        false,
        i === down + 1 ? 1 : 0,
        i === down + 3 ? 0 : 1,
      ]);
  }
  await page.getByRole("tab", { name: "Requests", exact: true }).click();
  await expect(page.locator(".dock tbody")).toContainText("No eligible server");
  await page.getByRole("button", { name: "Queue lost", exact: true }).click();
  await expect(page.locator(".worker")).toContainText("Queue 0/1");
  await expect(page.locator(".step")).toContainText("#2 · Queue lost");
});
test("flaps cannot borrow another window's detection or recovery", async ({
  request,
}) => {
  const { token } = await (await request.get("/api/v1/health")).json();
  const s: IncidentScenario = (
    await (await request.get("/api/v1/scenarios")).json()
  ).incident;
  const f = (timeMs: number, action: "down" | "up") => ({
    timeMs,
    action,
    serverId: "B",
  });
  s.faults = [
    f(1, "down"),
    f(2, "up"),
    f(10, "down"),
    f(25, "up"),
    f(30, "down"),
    f(55, "up"),
  ];
  expect(
    differences(s, {
      ...s,
      observationEndMs: 350,
      faults: [],
      healthChecks: { ...s.healthChecks, enabled: false },
    }),
  ).toEqual(["observation window", "fault schedule", "health checks"]);
  const run = (await (
    await request.post("/api/v1/preview", {
      headers: { "X-Forge-Token": token },
      data: s,
    })
  ).json()) as Run;
  const [first, second, last] = incidents(run.result.events);
  expect(delay(first)).toContain("Not detected");
  expect(delay(second)).toBe("10 ms");
  expect(delay(second, true)).toContain("Not detected");
  expect(delay(last)).toBe("Already excluded");
  expect(delay(last, true)).toBe("25 ms");
});
test("large recording seeks accurately and an empty workload still observes probes", async ({
  page,
  request,
}) => {
  const { token } = await (await request.get("/api/v1/health")).json();
  const s: IncidentScenario = (
    await (await request.get("/api/v1/scenarios")).json()
  ).incident;
  s.servers = Array.from({ length: 6 }, (_, i) => ({
    id: "s" + i,
    capacity: 500,
    serviceMs: 20,
    weight: 1,
  }));
  s.arrivals = Array(500).fill(0);
  s.faults = [];
  s.observationEndMs = 4000;
  const response = await request.post("/api/v1/simulations", {
    data: s,
    headers: { "X-Forge-Token": token },
  });
  expect(response.ok()).toBeTruthy();
  const run = (await response.json()) as Run;
  expect(run.result.events.length).toBe(3694);
  await page.goto("/#/experiments");
  await page.getByText("View replay").click();
  const slider = page.getByLabel("Event index");
  await expect(slider).toHaveValue("3694");
  await slider.press("Home");
  await expect(page.locator(".device.source")).toContainText("0 / 500");
  await slider.press("End");
  await expect(page.locator(".device.source")).toContainText("500 / 500");
  await page.getByLabel("Arrival times (ms)").fill("");
  await page.getByText("Run simulation").click();
  await expect(slider).toHaveValue("1200");
  await expect(page.locator(".figures")).toContainText("0 / 0");
  await expect(page.locator(".figures")).not.toContainText("NaN");
});
test("a failed second submission leaves the first run identifiable", async ({
  page,
}) => {
  await open(page);
  let attempts = 0;
  await page.route("**/api/v1/simulations", (r) =>
    r.request().method() === "POST" && ++attempts === 2
      ? r.fulfill({ status: 429, json: { message: "Busy" } })
      : r.continue(),
  );
  await page.getByText("Compare", { exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("saved in Experiments");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Recorded run")).toBeVisible();
});

test("compare both schemas and restore their distinct controls and metrics", async ({
  page,
  request,
}) => {
  const { token } = await (await request.get("/api/v1/health")).json();
  const presets = await (await request.get("/api/v1/scenarios")).json();
  async function save(data: unknown) {
    const r = await request.post("/api/v1/simulations", {
      headers: { "X-Forge-Token": token },
      data,
    });
    expect(r.ok()).toBeTruthy();
    return (await r.json()).id as string;
  }
  const classic = await save(presets.unequal);
  await save(presets.crash);
  for (const [index, version] of [
    [1, 1],
    [0, 2],
  ]) {
    await page.goto("/#/experiments");
    await page.getByLabel("Compare with").selectOption(classic);
    const comparison = page.locator(".comparison");
    await expect(comparison).toContainText(
      "scenario version and observation model",
    );
    await expect(
      comparison.getByRole("row", { name: /^Failed/ }).getByRole("cell"),
    ).toHaveText(["5", "—"]);
    await comparison.locator(".record").nth(index).press("Enter");
    await expect(page.getByLabel("Periodic probes")).toHaveCount(
      version === 1 ? 0 : 1,
    );
    await expect(page.locator(".figures")).toContainText(
      version === 1 ? "21 / 24" : "3 / 9",
    );
  }
});
