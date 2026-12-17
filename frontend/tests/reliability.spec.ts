import { expect, test, navigate } from "./support";
import { replay, type Run, type Scenario } from "../src/model";

test("every prefix of a native trace can be reconstructed backwards", async ({
  request,
}) => {
  const { token } = await (await request.get("/api/v1/health")).json();
  const scenario: Scenario = {
    version: 1,
    policy: "weighted",
    servers: [
      { id: "a", serviceMs: 5, weight: 2, capacity: 1 },
      { id: "b", serviceMs: 5, weight: 1, capacity: 0 },
    ],
    arrivals: [0, 0, 0, 0, 0, 5, 5, 10, 14, 15],
  };
  const response = await request.post("/api/v1/preview", {
    headers: { "X-Forge-Token": token },
    data: scenario,
  });
  expect(response.ok()).toBeTruthy();
  const { events, metrics } = ((await response.json()) as Run).result;
  // Compute queue occupancy from FIFO membership, independently of queueDepth.
  const waiting = new Map(scenario.servers.map((s) => [s.id, [] as number[]]));
  const nodes = scenario.servers.map((s) => ({
    ...s,
    queue: 0,
    active: 0,
    up: true,
    eligible: true,
    hits: 0,
    misses: 0,
    failed: 0,
    assigned: 0,
    completed: 0,
    rejected: 0,
  }));
  let arrived = 0;
  const snapshots = [structuredClone({ nodes, arrived })];
  for (const e of events) {
    if (e.type === "REQUEST_ARRIVED") arrived++;
    else {
      const node = nodes.find((n) => n.id === e.server)!;
      const queue = waiting.get(node.id)!;
      switch (e.type) {
        case "REQUEST_ROUTED":
          node.assigned++;
          break;
        case "REQUEST_QUEUED":
          queue.push(e.request);
          break;
        case "SERVICE_STARTED":
          if (queue.length) expect(queue.shift()).toBe(e.request);
          expect(node.active).toBe(0);
          node.active = e.request;
          break;
        case "SERVICE_COMPLETED":
          expect(node.active).toBe(e.request);
          node.active = 0;
          node.completed++;
          break;
        case "REQUEST_REJECTED":
          node.rejected++;
          break;
        default:
          throw Error(e.type);
      }
      node.queue = queue.length;
    }
    snapshots.push(structuredClone({ nodes, arrived }));
  }
  expect(metrics.rejected).toBeGreaterThan(0);
  expect(metrics.maxQueue).toBe(1);
  for (let i = events.length + 1; i >= -1; --i)
    expect(replay(scenario, events, i)).toEqual(
      snapshots[Math.max(0, Math.min(i, events.length))],
    );
  expect(replay(scenario, events, events.length)).toEqual(snapshots.at(-1));
});

test("reset cancels playback and reruns preserve results under new IDs", async ({
  page,
}) => {
  await page.goto("/#/playground");
  async function execute(): Promise<Run> {
    const response = page.waitForResponse("**/api/v1/simulations");
    await page.getByText("Run simulation").click();
    return (await response).json();
  }
  const first = await execute();
  const index = page.getByLabel("Event index");
  await expect(index).toHaveValue(String(first.result.events.length));
  await page.getByTitle("Play", { exact: true }).click();
  await expect(page.getByTitle("Pause")).toBeVisible();
  await page.getByTitle("Reset replay").click();
  await page.waitForTimeout(550); // longer than a 1× tick
  await expect(index).toHaveValue("0");
  await index.press("End");
  await expect(index).toHaveValue(String(first.result.events.length));
  await index.press("Home");
  const second = await execute();
  expect(second.id).not.toBe(first.id);
  expect(second.result).toEqual(first.result);
  await expect(index).toHaveValue(String(second.result.events.length));
});

test("history explains skipped files and recovers from an expired selection", async ({
  page,
}) => {
  await page.goto("/#/playground");
  await page.getByText("Run simulation").click();
  await expect(page.getByText("Recorded run")).toBeVisible();
  await page.route(
    "**/api/v1/simulations",
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "x-cloudforge-skipped": "1" },
      });
    },
    { times: 1 },
  );
  await page.route(
    "**/api/v1/simulations/*",
    (route) =>
      route.fulfill({
        status: 404,
        json: { message: "Experiment missing or expired." },
      }),
    { times: 1 },
  );
  await navigate(page, "Experiments");
  await expect(page.getByText(/Skipped 1 unreadable/)).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("expired");
  await page.getByText("Refresh history").click();
  await page.locator(".record").first().click();
  await page.getByText("View replay").click();
  await expect(page.getByText("Recorded run")).toBeVisible();
});

test("a failed lab poll clears previously reported readiness", async ({
  page,
}) => {
  await page.route("**/capabilities", (r) =>
    r.fulfill({ json: { engineError: "", dockerError: "" } }),
  );
  await page.route("**/api/v1/labs", (r) =>
    r.fulfill({
      json: {
        session: {
          id: "test",
          lab: "first",
          state: "READY",
          checkedAt: Date.now(),
          containers: "a running",
          samples: [],
        },
      },
    }),
  );
  await page.route("**/lab-sessions/test", (r) => r.abort());
  await page.goto("/#/playground");
  await navigate(page, "CloudLab");
  await expect(
    page.locator(".operations .badge").filter({ hasText: /^READY$/ }),
  ).toBeVisible();
  await expect(page.getByText("Status unknown")).toBeVisible({
    timeout: 10000,
  });
  await expect(
    page.locator(".operations .badge").filter({ hasText: /^READY$/ }),
  ).toHaveCount(0);
  await expect(page.getByText("Refresh session")).toBeEnabled();
});
