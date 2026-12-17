import { useState } from "react";
import {
  Play,
  Container,
  Server,
  Network,
  RefreshCw,
  Trash2,
  RotateCcw,
  Send,
  Square,
  Circle,
  CircleCheck,
  ArrowRight,
  Activity,
} from "lucide-react";
import type { Environment } from "../app/environment";
import type { LabState, Session } from "./useLab";
import { Hardware } from "../shared/Hardware";
import { Dialog, Loading, Notice } from "../shared/ui";
const templates = [
  {
    id: "first",
    title: "First server",
    label: "One Nginx server",
    description:
      "Send a real HTTP request to a local Nginx server. Inspect the response body, status code and round-trip time.",
    mission: "The First Server",
  },
  {
    id: "balance",
    title: "Load balancing",
    label: "Gateway + two backends",
    description:
      "Route HTTP requests through Nginx. Stop backend B, observe A serving traffic, then bring B back online.",
    mission: "Into Reality and The Production Incident",
  },
];
const operations: Record<string, string> = {
  start: "Starting containers",
  remove: "Removing project",
  reset: "Recreating project",
  send: "Sending requests",
  "stop-b": "Stopping backend B",
  "start-b": "Starting backend B",
  status: "Inspecting containers",
};
function NetworkView({
  balance,
  session,
}: {
  balance: boolean;
  session?: Session;
}) {
  const node = (
    label: string,
    kind: "source" | "router" | "server",
    state?: string,
  ) => (
    <div className="endpoint">
      <Hardware kind={kind} />
      <strong>{label}</strong>
      {session && state && (
        <small className={state === "Running" ? "success" : "danger"}>
          {state}
        </small>
      )}
    </div>
  );
  return (
    <div className="network-view">
      {node("Client", "source")}
      <ArrowRight />
      {balance ? (
        <>
          {node("Nginx", "router", "Running")}
          <svg
            className="fork"
            viewBox="0 0 60 132"
            stroke="currentColor"
            fill="none"
            strokeWidth="2"
          >
            <path d="M0 66H14Q30 66 30 48V20Q30 6 46 6H60M14 66Q30 66 30 84V112Q30 126 46 126H60" />
          </svg>
          <div className="stack">
            {node("Backend A", "server", "Running")}
            {node(
              "Backend B",
              "server",
              session?.stopped ? "Stopped" : "Running",
            )}
          </div>
        </>
      ) : (
        node("Nginx · A", "server", "Running")
      )}
    </div>
  );
}
function Responses({ samples }: { samples: Session["samples"] }) {
  const [selected, choose] = useState<number>();
  const sample = selected !== undefined ? samples[selected] : null;
  return (
    <div className="responses">
      <table>
        <thead>
          <tr>
            <th>Request</th>
            <th>HTTP status</th>
            <th>Response body</th>
            <th>Latency</th>
          </tr>
        </thead>
        <tbody>
          {samples.map((r, i) => (
            <tr key={i}>
              <td>
                <button onClick={() => choose(i)}>GET / · {i + 1}</button>
              </td>
              <td className={r.status === 200 ? "success" : "danger"}>
                {r.status || "Network error"}
              </td>
              <td>{r.body || "(empty)"}</td>
              <td>{r.ms.toFixed(2)} ms</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sample && (
        <Dialog
          title={"GET / · Request " + (selected! + 1)}
          close={() => choose(undefined)}
        >
          <p>
            {sample.status ? "HTTP " + sample.status : "Network error"} ·{" "}
            {sample.ms.toFixed(2)} ms
          </p>
          <pre>{sample.body || "(empty)"}</pre>
        </Dialog>
      )}
    </div>
  );
}
function Evidence({ s }: { s: Session }) {
  const e = s.evidence;
  const phases = [
    ["Baseline", e.baseline, 0],
    ["Degraded", e.degraded, e.stopAt],
    ["Recovery", e.recovery, e.restartAt],
  ] as const;
  return (
    <div className="phase-results stack">
      {phases.map(([name, data, at]) => (
        <details key={name}>
          <summary>
            {name} · A {data.a} · B {data.b}
          </summary>
          {at > 0 && (
            <p>
              Verified B {name === "Degraded" ? "stop" : "restart"} at{" "}
              {new Date(at).toLocaleTimeString()}.
            </p>
          )}
          <small>
            Transport errors {data.transportErrors} · Non-200 statuses{" "}
            {data.httpErrors} · Other bodies {data.other}
          </small>
          {data.latest.length > 0 ? (
            <>
              <p>Most recent measured batch</p>
              <Responses samples={data.latest} />
            </>
          ) : (
            <p>No measured responses yet.</p>
          )}
        </details>
      ))}
      {e.repeat && (
        <p className="notice">
          Restart came before the required evidence. Send a fresh baseline
          batch, then repeat the stop and restart sequence.
        </p>
      )}
      {s.stopped && !(s.sawA && s.sawB) && (
        <p className="notice">
          Missing baseline. Restart B and observe both backends before stopping
          B again.
        </p>
      )}
    </div>
  );
}
export function Lab({
  lab: l,
  env,
  mission = false,
}: {
  lab: LabState;
  env: Environment;
  mission?: boolean;
}) {
  const [selected, choose] = useState(mission ? "balance" : "first");
  const {
    s,
    ready,
    state,
    checking,
    problem,
    error,
    working,
    busy,
    unavailable,
    action,
  } = l;
  const template = templates.find((t) => t.id === (s?.lab ?? selected))!;
  const balance = template.id === "balance";
  const changing = busy || working;
  const op = s?.operation || l.pending;
  return (
    <div className={"lab-page stack " + (mission ? "" : "page")}>
      <header className="heading">
        <div>
          <div className="row">
            {mission ? <h2>Practical workspace</h2> : <h1>CloudLab</h1>}
            <span className="tag success">
              <Container /> Real infrastructure
            </span>
          </div>
          {!mission && (
            <p>
              Deploy local services, send HTTP requests and investigate
              recovery.
            </p>
          )}
        </div>
        <div className="row">
          <span
            className={
              "tag " +
              (!problem && !checking && !error && env.caps ? "success" : "")
            }
          >
            <i className="dot" />
            {checking
              ? "Checking Docker…"
              : error || !env.caps
                ? "Status unknown"
                : problem
                  ? "Docker offline"
                  : "Docker available"}
          </span>
          <button
            className="icon"
            title="Recheck Docker and session"
            disabled={checking || busy}
            onClick={l.recheck}
          >
            <RefreshCw />
          </button>
        </div>
      </header>
      {problem && (
        <div className="notice setup" role="alert">
          <h3>Docker unavailable</h3>
          <p>{problem}</p>
          <p>
            Start Docker Engine or Docker Desktop in Linux mode with Compose
            2.20+. On Windows, enable WSL integration for Ubuntu and reopen the
            terminal. Check <code>docker --context default version</code>.
          </p>
          <div className="row wrap">
            <button onClick={l.recheck} disabled={checking}>
              Recheck Docker
            </button>
            <a href="#/playground">Explore without Docker →</a>
          </div>
        </div>
      )}
      {error && (
        <div className="row wrap">
          <Notice>{error}</Notice>
          <button onClick={l.recheck}>Refresh session</button>
        </div>
      )}
      {l.removed && (
        <div className="row success" role="status">
          <CircleCheck />
          Project removed
        </div>
      )}
      {mission && s && !balance && (
        <p className="notice">
          Remove the first server before starting the load balancing challenge.
        </p>
      )}
      <div className="lab-grid">
        <div className="lab-list stack">
          <h3>Laboratories</h3>
          {templates.map((t, i) => {
            const Icon = i ? Network : Server;
            return (
              <button
                key={t.id}
                aria-pressed={t.id === template.id}
                disabled={!!s || changing || mission}
                onClick={() => choose(t.id)}
              >
                <Icon />
                <span>
                  {t.title}
                  <small>{t.label}</small>
                </span>
              </button>
            );
          })}
          <small>
            {s
              ? "Remove this project to switch labs."
              : "Each project requires local Docker. Starting or resetting can download the pinned Nginx image."}
          </small>
        </div>
        <section className="lab-map panel stack">
          <h2>{template.title}</h2>
          <p>{template.description}</p>
          <div className="blueprint">
            <span className="eyebrow">
              {ready ? "Observed containers" : "Planned topology"}
            </span>
            <NetworkView balance={balance} session={ready ? s! : undefined} />
          </div>
          {s ? (
            <>
              <small>
                Project <code>cf-{s.id}</code>
              </small>
              {ready && (
                <small>
                  Containers and local port checked at{" "}
                  {new Date(s.checkedAt).toLocaleTimeString()}. Send a request
                  to verify HTTP.
                </small>
              )}
              {s.error && (
                <Notice>
                  {s.error} Refresh status after resolving the problem or remove
                  this project.
                </Notice>
              )}
              {state === "INTERRUPTED" && (
                <div className="notice">
                  Java restarted. Unfinished evidence was discarded. Refresh
                  status and repeat the measurements, or remove the interrupted
                  project.
                </div>
              )}
            </>
          ) : (
            <small>Related mission · {template.mission}</small>
          )}
        </section>
        <section className="operations stack panel">
          <h3>Lab controls</h3>
          <div className="stack">
            <small>Project status</small>
            <strong
              className={
                "badge " +
                (ready ? "success" : state === "ERROR" ? "danger" : "muted")
              }
              role="status"
            >
              {state ?? (l.session === undefined ? "Unknown" : "Not running")}
            </strong>
          </div>
          {changing && (
            <Loading>{operations[op] ?? "Updating project"}…</Loading>
          )}
          {!s ? (
            <button
              className="primary"
              disabled={unavailable || l.session === undefined}
              onClick={() => action("start", template.id)}
            >
              <Play />
              Start {template.title.toLowerCase()}
            </button>
          ) : (
            <>
              {ready && balance && (
                <button
                  disabled={unavailable}
                  onClick={() => action(s.stopped ? "start-b" : "stop-b")}
                >
                  {s.stopped ? (
                    <>
                      <Play />
                      Restart B
                    </>
                  ) : (
                    <>
                      <Square />
                      Stop B
                    </>
                  )}
                </button>
              )}
              <button disabled={unavailable} onClick={() => action("status")}>
                <RefreshCw /> Refresh status
              </button>
              <button
                disabled={unavailable}
                onClick={() =>
                  confirm(
                    "Recreate this project and clear its measurements and recovery checklist?",
                  ) && action("reset")
                }
              >
                <RotateCcw /> Reset lab
              </button>
              <button
                className="danger"
                disabled={unavailable}
                onClick={() =>
                  confirm(
                    "Stop and remove this project and discard its measurements?",
                  ) && action("remove")
                }
              >
                <Trash2 />
                Stop &amp; remove
              </button>
            </>
          )}
        </section>
      </div>
      <div className="lab-output">
        <section className="panel stack">
          <div className="row wrap">
            <h3 className="row">
              <Activity />
              HTTP requests
            </h3>
            <span className="tag push">Measured</span>
          </div>
          <div className="row wrap">
            <code>GET /</code>
            <select
              aria-label="Request count"
              value={l.count}
              disabled={!ready || unavailable}
              onChange={(e) => l.amount(+e.target.value)}
            >
              {[1, 2, 4, 6, 10].map((n) => (
                <option key={n} value={n}>
                  {n} request{n === 1 ? "" : "s"}
                </option>
              ))}
            </select>
            <button
              className="primary"
              disabled={!ready || unavailable}
              onClick={() => action("send")}
            >
              <Send />
              Send requests
            </button>
          </div>
          {s?.samples.length ? (
            <Responses samples={s.samples} />
          ) : (
            <p className="muted">
              {ready
                ? "Send a batch to view status, body and latency for each response."
                : changing
                  ? "Waiting for the current operation to finish…"
                  : "Responses appear here after you start the lab and send a batch."}
            </p>
          )}
        </section>
        <section className="panel stack">
          <h3>{balance ? "Recovery checklist" : "What to observe"}</h3>
          {balance ? (
            <>
              {(
                [
                  [s?.sawA && s.sawB, "Observe A and B"],
                  [s?.failedOver, "Serve via A with B stopped"],
                  [s?.recovered, "Observe B after restart"],
                ] as const
              ).map(([done, text]) => (
                <div
                  key={text}
                  className={"row " + (done ? "success" : "muted")}
                >
                  {done ? <CircleCheck /> : <Circle />}
                  {text} ({done ? "done" : "pending"})
                </div>
              ))}
              {s?.evidence && <Evidence s={s} />}
              <small>
                Nginx uses passive failure handling. A 200 from A can hide a
                failed attempt on B. Retry counts are unknown. Wait at least two
                seconds after restarting B, then send a batch. Playground uses
                idealized periodic probes.
              </small>
              {s?.recovered && (
                <small className="success">
                  Keep this session open to validate Into Reality or The
                  Production Incident. Remove the project when finished.
                </small>
              )}
            </>
          ) : (
            <>
              <p>
                Check for HTTP 200 and the server identity in the response body.
                Select a GET request to inspect the measurement.
              </p>
              <small>
                Round-trip time includes network and host overhead. The console
                keeps the latest batch.
              </small>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
