import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { defineConfig } from "vite";

function buildCommit() {
  if (!existsSync("../.git")) return "source archive";
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: "..", encoding: "utf8" }).trim();
  const commit = git("rev-parse", "--verify", "HEAD");
  return commit + (git("status", "--porcelain") ? " (modified)" : "");
}

export default defineConfig({
  define: { __BUILD_COMMIT__: JSON.stringify(buildCommit()) },
});
