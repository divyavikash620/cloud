import { Lab } from "./Lab";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Campaign, type Level, type Progress } from "./Campaign";
import {
  FlaskConical,
  BookOpen,
  Workflow,
  History,
  Play,
  Columns2,
  Layers3,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./style.css";
import {
  api,
  type Scenario,
  type Run,
  type Metrics,
  type Capabilities,
  policies,
} from "./model";
import { Editor } from "./Editor";
import { Replay, display } from "./Replay";

function App() {
  const [levels, define] = useState<Level[]>([]),
    [level, challenge] = useState<Level>(),
    [progress, update] = useState<Progress>({});
  async function validate(data: object) {
    if (level) update(await api("challenges/" + level.id + "/validate", data));
  }
  const [page, nav] = useState("Playground"),
    [draft, edit] = useState<Scenario>(),
    [presets, setPresets] = useState<Record<string, Scenario>>({}),
    [preset, name] = useState("unequal");
  const [run, show] = useState<Run>(),
    [comparison, compare] = useState<Run[]>(),
    [server, select] = useState(0),
    [caps, setCaps] = useState<Capabilities>(),
    [history, save] = useState<
      { id: string; policy: keyof typeof policies; summary: Metrics }[]
    >([]);
  const [error, report] = useState(""),
    [busy, loading] = useState(false);
  async function task(work: () => Promise<void>) {
    loading(true);
    report("");
    try {
      await work();
    } catch (e) {
      report(String(e));
    } finally {
      loading(false);
    }
  }
  useEffect(() => {
    task(async () => {
      await api("health");
      const campaign = await api<{ levels: Level[] }>("campaigns");
      define(campaign.levels);
      try {
        update(await api("progress"));
      } catch (e) {
        report(String(e));
      }
      const items = await api<Record<string, Scenario>>("scenarios");
      setPresets(items);
      edit(items.unequal);
      const c = await api<Capabilities>("capabilities");
      setCaps(c);
      if (!c.engineError) show(await api<Run>("preview", items.unequal));
    });
  }, []);
  function load(s: Scenario, key: string, r?: Run) {
    challenge(undefined);
    name(key);
    edit(s);
    select(0);
    show(r);
    compare(undefined);
    nav("Playground");
  }
  function go(p: string) {
    report("");
    nav(p);
    if (p === "CloudLab" || (p === "Playground" && !level?.initial))
      challenge(undefined);
    if (p === "History") task(async () => save(await api("simulations")));
  }
  function execute(both = false) {
    task(async () => {
      const a = await api<Run>("simulations", draft);
      show(a);
      compare(undefined);
      if (both)
        compare([
          a,
          await api<Run>("simulations", {
            ...draft,
            policy: draft!.policy === "weighted" ? "roundRobin" : "weighted",
          }),
        ]);
    });
  }
  const dirty = run && JSON.stringify(run.scenario) !== JSON.stringify(draft);
  return (
    <>
      <header>
        <div className="logo">
          <Layers3 />
          CloudForge
        </div>
        <nav>
          {(
            [
              ["Campaigns", BookOpen],
              ["Playground", Workflow],
              ["CloudLab", FlaskConical],
              ["History", History],
            ] as const
          ).map(([p, I]) => (
            <button
              disabled={busy}
              key={p}
              aria-current={p === page ? "page" : undefined}
              onClick={() => go(p)}
            >
              <I />
              {p}
            </button>
          ))}
        </nav>
        <span
          className={"status " + (caps && !caps.engineError ? "online" : "")}
        >
          {!caps
            ? "Connecting"
            : caps.engineError
              ? "Engine offline"
              : "Local engine"}
        </span>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        {caps?.engineError && (
          <p role="alert">
            {caps.engineError} Build the native engine or set CLOUDFORGE_ENGINE,
            then restart and refresh.
          </p>
        )}
        {busy && <div role="status">Working…</div>}
        {page === "CloudLab" && (
          <Lab
            problem={caps?.dockerError}
            level={level}
            validate={validate}
            completed={!!progress.reality}
          />
        )}
        {page === "Campaigns" && (
          <Campaign
            levels={levels}
            progress={progress}
            start={(l) => {
              if (l.initial) {
                load(l.initial, l.title);
                challenge(l);
              } else {
                challenge(l);
                nav("CloudLab");
              }
            }}
            reset={() => {
              if (confirm("Clear all local campaign progress?"))
                task(async () =>
                  update(await api("progress", undefined, "DELETE")),
                );
            }}
          />
        )}
        {page === "History" && (
          <>
            <h1>Experiment history</h1>
            <p>
              The last 20 runs are saved locally. Select a run to restore its
              configuration and replay.
            </p>
            {!history.length && !busy && <p>No saved runs yet.</p>}
            {history.map((r) => (
              <button
                key={r.id}
                className="record"
                onClick={() =>
                  task(async () => {
                    const v = await api<Run>("simulations/" + r.id);
                    load(v.scenario, "saved", v);
                  })
                }
              >
                {new Date(+r.id.split("-")[0]).toLocaleString()} ·{" "}
                {policies[r.policy]} · {r.summary.completed}/{r.summary.arrived}{" "}
                completed · P95 {display(r.summary.p95Ms, " ms")}
              </button>
            ))}
          </>
        )}
        {page === "Playground" && draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              execute();
            }}
          >
            <div className="title">
              <h1>Playground</h1>
              <select
                aria-label="Scenario"
                disabled={busy}
                value={preset}
                onChange={(e) => load(presets[e.target.value], e.target.value)}
              >
                {!presets[preset] && (
                  <option value={preset} disabled>
                    {preset}
                  </option>
                )}
                <option value="unequal">Unequal machines</option>
                <option value="burst">Traffic burst</option>
              </select>
              <button
                className="push"
                type="button"
                disabled={busy || !!caps?.engineError || !!level}
                onClick={(e) => {
                  if (e.currentTarget.form?.reportValidity()) execute(true);
                }}
              >
                <Columns2 />
                Compare
              </button>
              <button
                className="primary"
                disabled={busy || !!caps?.engineError}
              >
                <Play />
                Run simulation
              </button>
            </div>
            {level?.initial && (
              <section className="objective">
                <h2>{level.title}</h2>
                <p>{level.objective}</p>
                <details>
                  <summary>Hint</summary>
                  {level.hint}
                </details>
                <button
                  type="button"
                  disabled={!run?.id || dirty || busy}
                  onClick={() => task(() => validate({ run: run?.id }))}
                >
                  Validate run
                </button>
                {progress[level.id] && (
                  <p className="passed">Level complete · {level.explanation}</p>
                )}
              </section>
            )}
            {dirty && (
              <p className="notice">
                Draft changed. Replay and metrics still show the previous run.
              </p>
            )}
            {comparison && (
              <section className="comparison">
                <div className="bar">
                  <h2>Identical traffic · simulated results</h2>
                  <button
                    className="push"
                    type="button"
                    onClick={() => compare(undefined)}
                  >
                    Close
                  </button>
                </div>
                {comparison.map((r) => {
                  const m = r.result.metrics;
                  return (
                    <button
                      type="button"
                      className="record"
                      key={r.id}
                      onClick={() => {
                        show(r);
                        edit(r.scenario);
                      }}
                    >
                      {policies[r.scenario.policy]} · {m.completed} completed ·{" "}
                      {m.rejected} rejected · P95 {display(m.p95Ms, " ms")} ·{" "}
                      {display(m.throughputRps, " r/s")} ↗
                    </button>
                  );
                })}
              </section>
            )}
            <div className="workspace">
              <div className="replay">
                <Replay
                  key={run?.id ?? "draft"}
                  draft={draft}
                  run={run}
                  select={(i) => select(Math.min(i, draft.servers.length - 1))}
                />
              </div>
              <Editor
                allowed={level?.initial ? level.allowed : undefined}
                key={preset === "saved" ? run?.id : preset}
                s={draft}
                i={server}
                select={select}
                edit={(s) => {
                  edit(s);
                  compare(undefined);
                }}
              />
            </div>
          </form>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
