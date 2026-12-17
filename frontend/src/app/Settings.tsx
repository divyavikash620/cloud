import { useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import { Appearance, speeds, type Preferences } from "./preferences";
import type { Environment } from "./environment";
import type { LabState } from "../lab/useLab";
import { Systems } from "./Shell";
import { Notice } from "../shared/ui";
import { message } from "../model";
import { version } from "../../package.json";
declare const __BUILD_COMMIT__: string;
export function Settings({
  prefs: p,
  env,
  lab,
  reset,
}: {
  prefs: Preferences;
  env: Environment;
  lab: LabState;
  reset: () => Promise<void>;
}) {
  const [failure, report] = useState("");
  const [busy, wait] = useState(false);
  const [cleared, done] = useState(false);
  async function clear() {
    if (
      !confirm(
        "Reset all completed missions and discard the current practice draft? Saved experiments and Docker projects are kept.",
      )
    )
      return;
    report("");
    wait(true);
    try {
      await reset();
      done(true);
    } catch (e) {
      report(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="page settings stack">
      <header className="heading">
        <div>
          <h1>Settings</h1>
          <p>Preferences for this browser and your local installation.</p>
        </div>
        <span className="tag">CloudForge v{version}</span>
      </header>
      <section className="panel stack">
        <h2>Workspace</h2>
        <div className="row wrap">
          <strong>Appearance</strong>
          <Appearance prefs={p} labels />
        </div>
        <label>
          Motion
          <select
            value={p.motion}
            onChange={(e) => p.setMotion(e.target.value as typeof p.motion)}
          >
            <option value="system">Use device preference</option>
            <option value="reduce">Reduce motion</option>
          </select>
        </label>
        <label>
          Default playback speed
          <select
            value={p.speed}
            onChange={(e) => p.setSpeed(e.target.value as typeof p.speed)}
          >
            {speeds.map((v) => (
              <option value={v} key={v}>
                {v}×
              </option>
            ))}
          </select>
        </label>
        <label>
          Desktop sidebar
          <select
            value={p.sidebar}
            onChange={(e) => p.setSidebar(e.target.value as typeof p.sidebar)}
          >
            <option value="expanded">Expanded</option>
            <option value="compact">Compact</option>
          </select>
        </label>
      </section>
      <section className="panel stack">
        <div className="row wrap">
          <h2>Environment diagnostics</h2>
          <button
            className="push"
            onClick={lab.recheck}
            disabled={env.checking || lab.busy}
          >
            <RefreshCw />
            Refresh
          </button>
        </div>
        <div className="row wrap">
          <small>
            Frontend build{" "}
            <code data-testid="build-commit" title={__BUILD_COMMIT__}>
              {__BUILD_COMMIT__.replace(/^([a-f0-9]{12})[a-f0-9]+/, "$1")}
            </code>
          </small>
          {env.caps && (
            <>
              <small>
                Backend {env.caps.backendVersion ?? "unknown"} · Java{" "}
                {env.caps.javaVersion ?? "unknown"}
              </small>
              <small>Engine {env.caps.engineVersion || "unavailable"}</small>
            </>
          )}
        </div>
        <Systems env={env} detail />
        {env.caps?.engineError && (
          <p>
            Run <code>bash scripts/native.sh</code> or check CLOUDFORGE_ENGINE,
            restart Java and refresh.
          </p>
        )}
        <small>
          Docker is optional for simulations.{" "}
          <a className="accent" href="#/cloudlab">
            Open CloudLab
          </a>{" "}
          for setup and session recovery.
        </small>
      </section>
      <section className="panel stack">
        <h2>Learning progress</h2>
        {env.progressError && (
          <Notice>
            {env.progressError} Back up your files before resetting progress.
          </Notice>
        )}
        {failure && <Notice>{failure}</Notice>}
        <div className="row wrap">
          <span>
            {env.count} of {env.levels.length} missions complete
          </span>
          <button
            className="danger push"
            disabled={busy || (!env.count && !env.progressError)}
            onClick={clear}
          >
            <RotateCcw />
            Reset progress
          </button>
        </div>
        {cleared && <p role="status">Progress reset.</p>}
      </section>
    </div>
  );
}
