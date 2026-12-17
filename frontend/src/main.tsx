import { Shell, type Page } from "./Shell";
import { ExperimentHistory, Comparison, type Summary } from "./Experiments";
import { Play, Columns2, Layers3, LoaderCircle } from "lucide-react";
import { Lab } from "./Lab";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Objective, Campaign, type Level, type Progress } from "./Campaign";
import "@fontsource-variable/inter/index.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "./style.css";
import {
  api,
  draftError,
  message,
  type Scenario,
  type Run,
  type Capabilities,
} from "./model";
import { Editor } from "./Editor";
import { Replay } from "./Replay";

function App() {
  const [levels, define] = useState<Level[]>([]),
    [level, challenge] = useState<Level>(),
    [progress, update] = useState<Progress>({});
  const [validated, setValidated] = useState(false);
  async function validate(data: object) {
    if (!level) return;
    update(await api("challenges/" + level.id + "/validate", data));
    setValidated(true);
  }
  const [page, nav] = useState<Page>("Playground"),
    [draft, edit] = useState<Scenario>(),
    [presets, setPresets] = useState<Record<string, Scenario>>({}),
    [preset, name] = useState("unequal");
  const serverTabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [revision, remount] = useState(0);
  const [baseline, resetTo] = useState<Scenario>();
  const [run, show] = useState<Run>(),
    [comparison, compare] = useState<Run[]>(),
    [server, select] = useState(0),
    [caps, setCaps] = useState<Capabilities>(),
    [history, save] = useState<Summary[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [progressError, setProgressError] = useState("");
  const [error, report] = useState(""),
    [busy, loading] = useState(true);
  async function task(work: () => Promise<void>) {
    loading(true);
    report("");
    try {
      await work();
    } catch (e) {
      report(message(e));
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
        setProgressError(message(e));
      }
      const items = await api<Record<string, Scenario>>("scenarios");
      setPresets(items);
      resetTo(items.unequal);
      edit(items.unequal);
      const c = await api<Capabilities>("capabilities");
      setCaps(c);
      if (!c.engineError) show(await api<Run>("preview", items.unequal));
    });
  }, []);
  function load(s: Scenario, key: string, r?: Run) {
    report("");
    setValidated(false);
    challenge(undefined);
    resetTo(s);
    name(key);
    edit(s);
    select(0);
    show(r);
    compare(undefined);
    nav("Playground");
    window.scrollTo(0, 0);
  }
  function startLevel(next: Level) {
    if (next.initial) load(next.initial, next.title);
    else {
      setValidated(false);
      nav("CloudLab");
      window.scrollTo(0, 0);
    }
    challenge(next);
  }
  function go(p: Page) {
    report("");
    nav(p);
    if (
      (p === "CloudLab" && level?.initial) ||
      (p === "Playground" && !level?.initial)
    ) {
      challenge(undefined);
      setValidated(false);
    }
    if (p === "History")
      task(async () => {
        save([]);
        setSkipped(0);
        save(
          await api<Summary[]>("simulations", undefined, "GET", (h) =>
            setSkipped(Number(h.get("X-CloudForge-Skipped")) || 0),
          ),
        );
      });
  }
  function execute(both = false) {
    if (!draft || busy) return;
    const issue = draftError(draft);
    if (issue) {
      report(issue);
      return;
    }
    task(async () => {
      setValidated(false);
      const a = await api<Run>("simulations", draft);
      show(a);
      compare(undefined);
      if (both)
        try {
          compare([
            a,
            await api<Run>("simulations", {
              ...draft,
              policy: draft.policy === "weighted" ? "roundRobin" : "weighted",
            }),
          ]);
        } catch (e) {
          throw Error(
            "The first run was saved. Comparison failed. " + message(e),
          );
        }
    });
  }
  const next =
    level &&
    levels.find(
      (l) =>
        l.prerequisites.includes(level.id) &&
        l.prerequisites.every((k) => progress[k]),
    );
  const dirty = run && JSON.stringify(run.scenario) !== JSON.stringify(draft);
  return (
    <>
      <Shell page={page} busy={busy} go={go} caps={caps} />
      <main>
        {error && <p role="alert">{error}</p>}
        {caps?.engineError && (
          <p role="alert">
            {caps.engineError} Build the native engine or set CLOUDFORGE_ENGINE,
            then restart and refresh.
          </p>
        )}
        {!caps && (
          <section className="empty">
            {busy ? (
              <div role="status">
                <LoaderCircle className="spin" /> Loading workspace…
              </div>
            ) : (
              <button onClick={() => location.reload()}>Reconnect</button>
            )}
          </section>
        )}
        {page === "CloudLab" && (
          <Lab
            problem={caps?.dockerError}
            level={level}
            validate={validate}
            completed={validated}
          />
        )}
        {page === "Campaigns" && (
          <Campaign
            problem={progressError}
            levels={levels}
            progress={progress}
            start={startLevel}
            reset={() => {
              if (confirm("Clear all local campaign progress?")) {
                challenge(undefined);
                setValidated(false);
                task(async () => {
                  update(await api("progress", undefined, "DELETE"));
                  setProgressError("");
                });
              }
            }}
          />
        )}
        {page === "History" && (
          <ExperimentHistory
            history={history}
            skipped={skipped}
            retry={() => go("History")}
            failed={!!error}
            busy={busy}
            open={() => go("Playground")}
            restore={(id) =>
              task(async () => {
                const r = await api<Run>("simulations/" + id);
                load(r.scenario, "Saved run", r);
              })
            }
          />
        )}
        {page === "Playground" && caps && draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              execute();
            }}
          >
            <div className="title">
              <h1>Playground</h1>
              <div className="scenario">
                <Layers3 />
                <select
                  aria-label="Scenario"
                  disabled={busy}
                  value={preset}
                  onChange={(e) =>
                    load(presets[e.target.value], e.target.value)
                  }
                >
                  {!presets[preset] && (
                    <option value={preset} disabled>
                      {preset}
                    </option>
                  )}
                  <option value="unequal">Unequal machines</option>
                  <option value="burst">Traffic burst</option>
                </select>
              </div>
              <div className="actions push">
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
                  {busy ? (
                    <LoaderCircle className="spin" />
                  ) : (
                    <Play fill="currentColor" />
                  )}
                  {busy ? "Working…" : "Run simulation"}
                </button>
              </div>
            </div>
            {level?.initial && (
              <Objective level={level} done={validated}>
                {validated && next ? (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => startLevel(next)}
                  >
                    Next level
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!run?.id || dirty || busy || validated}
                    onClick={() => task(() => validate({ run: run?.id }))}
                  >
                    Validate run
                  </button>
                )}
              </Objective>
            )}
            {dirty && (
              <p className="notice" role="status">
                Draft changed. Replay and metrics still show the previous run.
              </p>
            )}
            {comparison && (
              <Comparison
                runs={comparison}
                id={run?.id}
                close={() => compare(undefined)}
                choose={(r) => {
                  show(r);
                  edit(r.scenario);
                }}
              />
            )}
            <div className="workspace">
              <Replay
                key={run?.id ?? "draft"}
                draft={draft}
                run={run}
                select={(i) => {
                  select(i);
                  serverTabs.current[i]?.focus();
                }}
              />
              <Editor
                tabs={serverTabs}
                busy={busy}
                reset={() => {
                  edit(baseline!);
                  report("");
                  setValidated(false);
                  remount((x) => x + 1);
                  select(0);
                  compare(undefined);
                }}
                changed={JSON.stringify(draft) !== JSON.stringify(baseline)}
                allowed={level?.initial ? level.allowed : undefined}
                key={preset + revision}
                s={draft}
                i={server}
                select={select}
                edit={(s) => {
                  edit(s);
                  report("");
                  setValidated(false);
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
