import { test, expect, shot } from "./support";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { readFileSync } from "node:fs";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
import type { Session } from "../src/lab/useLab";

// All three JVMs are test-owned. Never interrupt the host daemon or the user's process.
test("abrupt Java exit, scoped daemon loss and project-specific recovery", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.TEST_DOCKER !== "1",
    "Opt in to real Compose and disposable JVMs",
  );
  test.setTimeout(280000);
  const data = mkdtempSync(resolve(tmpdir(), "forge-restart-"));
  const control = "cf-control-" + randomUUID();
  let child: ChildProcess | undefined;
  let base = "",
    token = "",
    project = "";
  function docker(...args: string[]) {
    return execFileSync("docker", ["--context", "default", ...args], {
      encoding: "utf8",
      timeout: 95000,
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  }
  function compose(id: string, ...args: string[]) {
    return docker(
      "compose",
      "--project-name",
      id,
      "-f",
      "../labs/first.yaml",
      ...args,
    );
  }
  function resources(id: string) {
    const label = "label=com.docker.compose.project=" + id;
    return [
      docker("ps", "-aq", "--filter", label),
      docker("network", "ls", "-q", "--filter", label),
    ];
  }
  async function stop(abrupt = false) {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, "exit");
    child.kill(abrupt ? "SIGKILL" : "SIGTERM");
    await exited;
  }
  async function launch(disable = false) {
    let output = "";
    child = spawn(
      "java",
      [
        "-Dcloudforge.disableDocker=" + disable,
        "-jar",
        "target/cloudforge-" + version + ".jar",
        "--server.port=0",
      ],
      {
        cwd: resolve("../backend"),
        env: { ...process.env, CLOUDFORGE_DATA: data },
      },
    );
    child.stdout!.on("data", (chunk) => (output += chunk));
    child.stderr!.on("data", (chunk) => (output += chunk));
    await expect
      .poll(() => /Tomcat started on port (\d+)/.test(output), {
        timeout: 40000,
      })
      .toBe(true);
    base =
      "http://127.0.0.1:" + output.match(/Tomcat started on port (\d+)/)![1];
    token = (await (await request.get(base + "/api/v1/health")).json()).token;
  }
  async function api(path: string, method = "GET", data?: object) {
    const response = await request.fetch(base + "/api/v1/" + path, {
      method,
      data,
      headers: { "X-Forge-Token": token },
    });
    expect(response.ok()).toBeTruthy();
    return response.json();
  }
  try {
    compose(control, "up", "-d", "--wait");
    const before = resources(control);
    expect(before[0]).not.toBe("");
    expect(before[1]).not.toBe("");
    await launch();
    const session: Session = await api("labs/first/start", "POST", {});
    expect(session.id).toMatch(/^[0-9a-f-]{36}$/);
    project = "cf-" + session.id;
    const path = "lab-sessions/" + session.id;
    async function state(want: string) {
      await expect
        .poll(async () => (await api(path)).state, { timeout: 100000 })
        .toBe(want);
    }
    await state("READY");
    await api(path + "/actions", "POST", { action: "send", count: 2 });
    await state("READY");
    expect((await api(path)).sawA).toBe(true);
    await stop(true);
    await launch(true);
    expect((await api(path)).state).toBe("INTERRUPTED");
    await api(path, "DELETE");
    await state("ERROR");
    expect(resources(project)[0]).not.toBe("");
    await stop();
    await launch();
    const recovered = await api(path);
    expect(recovered.state).toBe("INTERRUPTED");
    expect(recovered.sawA).toBe(false);
    expect(recovered.samples).toHaveLength(0);
    await page.goto(base + "/#/cloudlab");
    await expect(page.getByText(/Java restarted/)).toBeVisible({
      timeout: 15000,
    });
    await shot(page, "lab-interrupted");
    await page.getByRole("button", { name: "Refresh status" }).click();
    await expect(page.locator(".operations .badge")).toHaveText("READY", {
      timeout: 20000,
    });
    await api(path, "DELETE");
    await state("REMOVED");
    expect(resources(project)).toEqual(["", ""]);
    expect(resources(control)).toEqual(before);
    expect(compose(control, "ps", "--status", "running", "--services")).toBe(
      "a",
    );
  } finally {
    await stop();
    // An interrupted start may have left only the identity file.
    const file = readdirSync(data).find((n) =>
      /^lab-[a-f0-9-]{36}\.json$/.test(n),
    );
    if (!project && file) project = "cf-" + file.slice(4, -5);
    try {
      if (project && resources(project).some(Boolean))
        compose(project, "down", "-t", "2");
    } finally {
      compose(control, "down", "-t", "2");
      expect(resources(control)).toEqual(["", ""]);
    }
  }
});
