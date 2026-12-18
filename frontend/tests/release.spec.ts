import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { test, expect, navigate, shot } from "./support";

test("served release matches checkout and opens a native incident recording", async ({
  page,
}) => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  const commit = existsSync("../.git")
    ? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
    : "source archive";
  await page.goto("/#/settings");
  await expect(page.getByText("CloudForge v" + version)).toBeVisible();
  await expect(page.getByTestId("build-commit")).toHaveAttribute(
    "title",
    commit,
  );
  await expect(
    page.getByText("Backend " + version + " · Java", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Engine " + version, { exact: true }),
  ).toBeVisible();
  await shot(page, "release");
  await navigate(page, "Home");
  const preview = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/preview") &&
      r.request().postDataJSON()?.version === 2,
  );
  await page.getByText("Explore failure scenarios").click();
  const { scenario, result } = await (await preview).json();
  expect(scenario.version).toBe(2);
  expect(result.version).toBe(2);
  expect(result.engineVersion).toBe(version);
  expect(
    result.events.some(
      (event: { type: string }) => event.type === "HEALTH_CHANGED",
    ),
  ).toBe(true);
  await expect(page.getByText("Sample replay")).toBeVisible();
  await expect(page.locator(".changes button")).toHaveCount(4);
});
