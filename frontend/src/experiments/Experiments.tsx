import { useEffect, useState } from "react";
import {
  Plus,
  History,
  Play,
  RefreshCw,
  ChartColumn,
  ArrowRight,
} from "lucide-react";
import {
  api,
  message,
  policies,
  type Policy,
  type Metrics,
  type Run,
} from "../model";
import { Loading, Notice } from "../shared/ui";
import { MetricsPanel } from "../simulation/Analysis";
import { Comparison, Distribution, IncidentDetails } from "./Comparison";

type Summary = { id: string; policy: Policy; summary: Metrics };
function date(id: string) {
  return new Date(Number(id.split("-")[0])).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}
function Details({ run: r, restore }: { run: Run; restore: (r: Run) => void }) {
  const s = r.scenario;
  return (
    <>
      <div className="row wrap">
        <h2>{policies[s.policy]}</h2>
        <span className="tag">Simulation</span>
        <button className="primary push" onClick={() => restore(r)}>
          <Play />
          View replay
        </button>
      </div>
      <small>
        {date(r.id)} · Engine {r.result.engineVersion} · Scenario v{s.version}
      </small>
      <h3>Final run results</h3>
      <MetricsPanel m={r.result.metrics} />
      <IncidentDetails run={r} />
      <Distribution runs={[r]} />
      <h3>Input configuration</h3>
      {s.traffic ? (
        <p>
          {s.traffic.count} requests at {s.traffic.intervalMs} ms intervals
        </p>
      ) : (
        <details>
          <summary>{s.arrivals!.length} explicit arrivals</summary>
          <p className="mono">{s.arrivals!.join(", ")} ms</p>
        </details>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Server",
                "Service",
                "Queue slots",
                "Weight",
                "Completed",
                "Rejected",
                "Failed",
                "Peak queue",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.servers.map((n, i) => {
              const m = r.result.metrics.servers[i];
              return (
                <tr key={n.id}>
                  <td>{n.id}</td>
                  <td>{n.serviceMs} ms</td>
                  <td>{n.capacity}</td>
                  <td>{n.weight}</td>
                  <td>{m.completed}</td>
                  <td>{m.rejected}</td>
                  <td>{m.failed ?? "—"}</td>
                  <td>{m.maxQueue}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Experiments({ restore }: { restore: (r: Run) => void }) {
  const [history, save] = useState<Summary[]>();
  const [skipped, skip] = useState(0);
  const [revision, reload] = useState(0);
  const [first, select] = useState("");
  const [second, compare] = useState("");
  const [runs, setRuns] = useState<Run[]>();
  const [error, report] = useState("");
  useEffect(() => {
    let active = true;
    report("");
    save(undefined);
    setRuns(undefined);
    skip(0);
    select("");
    compare("");
    api<Summary[]>("simulations", undefined, "GET", (h) => {
      if (active) skip(Number(h.get("X-CloudForge-Skipped")) || 0);
    })
      .then((rows) => {
        if (active) {
          save(rows);
          select(rows[0]?.id ?? "");
        }
      })
      .catch((e) => {
        if (active) report(message(e));
      });
    return () => {
      active = false;
    };
  }, [revision]);
  useEffect(() => {
    if (!first) return;
    let active = true;
    setRuns(undefined);
    report("");
    Promise.all(
      [first, second]
        .filter(Boolean)
        .map((id) => api<Run>("simulations/" + id)),
    )
      .then((data) => {
        if (active) setRuns(data);
      })
      .catch((e) => {
        if (active) report(message(e));
      });
    return () => {
      active = false;
    };
  }, [first, second]);
  return (
    <div className="page notebook stack">
      <header className="heading">
        <div>
          <h1>Experiments</h1>
          <p>Inspect saved runs and compare routing decisions.</p>
        </div>
        <a href="#/playground" className="primary btn">
          <Plus />
          New experiment
        </a>
      </header>
      {skipped > 0 && (
        <div className="notice">
          Skipped {skipped} unreadable or incompatible experiment{" "}
          {skipped === 1 ? "file" : "files"}. Back up your data before restoring
          missing runs.
        </div>
      )}
      {error && <Notice>{error}</Notice>}
      {error && (
        <button onClick={() => reload((n) => n + 1)}>
          <RefreshCw />
          Refresh history
        </button>
      )}
      {!history && !error && <Loading>Loading experiments…</Loading>}
      {history &&
        (history.length === 0 ? (
          <section className="panel empty stack">
            <History />
            <h2>{skipped ? "No readable runs" : "No recorded runs"}</h2>
            <p>
              Run a simulation to save its configuration, event trace and final
              results here. Previews are temporary.
            </p>
            <a className="btn" href="#/playground">
              Open playground
              <ArrowRight />
            </a>
          </section>
        ) : (
          <div className="notebook-grid">
            <section className="history-list stack">
              <h3>
                Recent runs <small>· {history.length} / 20</small>
              </h3>
              {history.map(({ id, policy, summary: m }) => (
                <button
                  key={id}
                  className="record"
                  aria-pressed={first === id}
                  onClick={() => {
                    select(id);
                    compare("");
                  }}
                >
                  <span className="row">
                    <ChartColumn />
                    {policies[policy]}
                  </span>
                  <small>{date(id)}</small>
                  <small>
                    {m.servers.length}{" "}
                    {m.servers.length === 1 ? "server" : "servers"} ·{" "}
                    {m.completed}/{m.arrived} completed{" "}
                    {m.failed !== undefined ? " · " + m.failed + " failed" : ""}
                  </small>
                </button>
              ))}
            </section>
            <section className="detail panel stack">
              {history.length > 1 && (
                <label className="row wrap">
                  Compare with
                  <select
                    value={second}
                    onChange={(e) => compare(e.target.value)}
                  >
                    <option value="">Select a saved run</option>
                    {history.map(
                      ({ id, policy }, i) =>
                        id !== first && (
                          <option key={id} value={id}>
                            {i + 1} · {policies[policy]} · {date(id)}
                          </option>
                        ),
                    )}
                  </select>
                </label>
              )}
              {!runs && !error && <Loading>Opening run…</Loading>}
              {runs &&
                (runs.length === 1 ? (
                  <Details run={runs[0]} restore={restore} />
                ) : (
                  <Comparison a={runs[0]} b={runs[1]} choose={restore} />
                ))}
            </section>
          </div>
        ))}
    </div>
  );
}
