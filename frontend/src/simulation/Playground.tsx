import { useState } from "react";
import { Play, Columns2, RotateCcw } from "lucide-react";
import type { Environment } from "../app/environment";
import type { Preferences } from "../app/preferences";
import type { Level } from "../learning/content";
import { Notice, Dialog } from "../shared/ui";
import { Comparison } from "../experiments/Comparison";
import { Replay } from "./Replay";
import type { Workbench } from "./useWorkbench";
export function Playground({
  env,
  prefs,
  work: w,
  level,
}: {
  env: Environment;
  prefs: Preferences;
  work: Workbench;
  level?: Level;
}) {
  const [axis, setAxis] = useState("health");
  const [closed, close] = useState(false);
  const stop =
    !!w.issue || !env.caps || !!env.caps.engineError || w.busy || w.sample;
  function compare() {
    close(false);
    w.execute(w.draft.version === 2 ? axis : "policy");
  }
  const presets = env.course!.presets;
  return (
    <div className="bench">
      <div className="bench-bar row wrap">
        {!level ? (
          <>
            <h1>Playground</h1>
            <select
              aria-label="Scenario"
              value={w.preset}
              disabled={w.busy}
              onChange={(e) => w.load(presets[e.target.value], e.target.value)}
            >
              {!presets[w.preset] && <option disabled>{w.preset}</option>}
              <option value="unequal">Unequal machines</option>
              <option value="burst">Traffic burst</option>
              <option value="incident">Incident · Detection</option>
              <option value="crash">Incident · Queue loss</option>
            </select>
          </>
        ) : (
          <strong>
            Simulation · {w.draft.servers.length}{" "}
            {w.draft.servers.length === 1 ? "worker" : "workers"}
          </strong>
        )}
        {w.dirty ? (
          <span
            className="tag accent"
            title="The recording still shows the previous run."
          >
            Draft changed
          </span>
        ) : w.run?.id ? (
          <span className="success saved" role="status">
            Run saved
          </span>
        ) : null}
        <div className="push row">
          <button
            className="icon"
            title="Reset draft to loaded configuration"
            disabled={!w.changed || w.busy}
            onClick={w.reset}
          >
            <RotateCcw />
          </button>
          {!level && w.draft.version === 2 && (
            <select
              aria-label="Comparison target"
              value={axis}
              onChange={(e) => setAxis(e.target.value)}
              disabled={w.busy}
            >
              <option value="health">
                Probes {w.draft.healthChecks.enabled ? "off" : "on"}
              </option>
              <option
                value="roundRobin"
                disabled={w.draft.policy === "roundRobin"}
              >
                Round robin
              </option>
              <option value="weighted" disabled={w.draft.policy === "weighted"}>
                Weighted RR
              </option>
              <option
                value="leastOutstanding"
                disabled={w.draft.policy === "leastOutstanding"}
              >
                Least outstanding
              </option>
            </select>
          )}
          {!level && (
            <button
              disabled={
                stop || (w.draft.version === 2 && axis === w.draft.policy)
              }
              onClick={compare}
            >
              <Columns2 />
              Compare
            </button>
          )}
          <button
            disabled={stop}
            className="primary"
            onClick={() => w.execute()}
          >
            <Play />
            {w.busy ? "Running…" : w.sample ? "Loading…" : "Run simulation"}
          </button>
        </div>
      </div>
      {(w.issue || w.error || env.caps?.engineError) && (
        <Notice>
          {env.caps?.engineError
            ? env.caps.engineError +
              " Rebuild the native engine, then refresh in Settings."
            : w.issue || w.error}
        </Notice>
      )}
      <Replay
        work={w}
        key={w.run?.id ?? "draft"}
        level={level}
        speed={prefs.speed}
      />
      {w.comparison && (
        <button className="reopen" onClick={() => close(false)}>
          Review comparison
        </button>
      )}
      {w.comparison && !closed && (
        <Dialog title="Run comparison" close={() => close(true)}>
          <Comparison
            a={w.comparison[0]}
            b={w.comparison[1]}
            choose={(r) => {
              w.choose(r);
              close(true);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
