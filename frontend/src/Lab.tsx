import { Hardware } from "./Hardware";
import {
  Circle,
  CircleCheck,
  Container,
  FlaskConical,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  Play,
  Trash2,
  Activity,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, message, type Capabilities } from "./model";
import { Objective, type Level } from "./Campaign";
type Session = {
  id: string;
  lab: string;
  state: string;
  operation?: string;
  checkedAt: number;
  containers: string;
  error: string;
  stopped: boolean;
  sawA: boolean;
  sawB: boolean;
  failedOver: boolean;
  recovered: boolean;
  samples: { body: string; status: number; ms: number }[];
};
const labs = [
  {
    id: "first",
    name: "First server",
    description:
      "Send a real HTTP request to a single Nginx server and inspect its response.",
  },
  {
    id: "balance",
    name: "Load balancing",
    description:
      "Observe both upstreams. Stop B, send another batch, restart B and check that it returns.",
  },
];
export function Lab({
  problem: initialProblem,
  level,
  validate,
  completed,
}: {
  problem?: string;
  level?: Level;
  validate: (data: object) => Promise<void>;
  completed: boolean;
}) {
  const [pending, operation] = useState("");
  const [revision, retry] = useState(0);
  const [problem, setProblem] = useState(initialProblem);
  const [checking, check] = useState(true);
  const [session, set] = useState<Session | null>();
  const [error, report] = useState("");
  const [count, amount] = useState(6);
  const [busy, wait] = useState(false);
  const working =
    session && ["STARTING", "WORKING", "REMOVING"].includes(session.state);
  const ready =
    !problem && session && ["READY", "DEGRADED"].includes(session.state);
  function recheck() {
    report("");
    check(true);
    set(undefined);
    retry((x) => x + 1);
  }
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Capabilities>("capabilities"),
      api<{ session: Session | null }>("labs"),
    ])
      .then(([caps, data]) => {
        if (!active) return;
        setProblem(caps.dockerError);
        set(data.session);
      })
      .catch((e) => {
        if (active) report(message(e));
      })
      .finally(() => {
        if (active) check(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  useEffect(() => {
    if (!session || (!working && !ready) || busy || checking || problem) return;
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const next = await api<Session>("lab-sessions/" + session.id);
          if (active) set(next);
        } catch (e) {
          if (active) {
            set(undefined);
            report(
              message(e) +
                " Session status is unknown. Recheck before sending another action.",
            );
          }
        }
      },
      working ? 750 : 4000,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [session, working, ready, busy, checking, problem]);
  // Background tabs can throttle timers. Discard an old observation on return.
  useEffect(() => {
    if (!ready || busy) return;
    function visible() {
      if (!document.hidden) recheck();
    }
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [ready, busy]);
  async function action(name: string, lab?: string) {
    operation(name);
    wait(true);
    report("");
    try {
      const path = "lab-sessions/" + session?.id;
      if (name === "validate") await validate({ session: session?.id });
      else
        set(
          await (lab
            ? api<Session>("labs/" + lab + "/start", {})
            : name === "remove"
              ? api<Session>(path, undefined, "DELETE")
              : api<Session>(path + "/actions", {
                  action: name,
                  count: name === "send" ? count : 0,
                })),
        );
    } catch (e) {
      set(undefined);
      report(message(e) + " Refresh the session before retrying.");
    } finally {
      wait(false);
    }
  }
  const s = session?.state === "REMOVED" ? null : session;
  const state =
    problem && (s?.state === "READY" || s?.state === "DEGRADED")
      ? "UNKNOWN"
      : s?.state;
  const unavailable = !!problem || busy || !!working || checking;
  const active = labs.find((l) => l.id === s?.lab);
  const activity: Record<string, string> = {
    start: "Starting containers",
    reset: "Recreating project",
    remove: "Removing project",
    send: "Sending requests",
    "stop-b": "Stopping backend B",
    "start-b": "Starting backend B",
    status: "Inspecting containers",
    validate: "Validating recovery",
  };
  return (
    <div className="page">
      <div className="title">
        <h1>CloudLab</h1>
        <span className="tag">
          <FlaskConical />
          Real infrastructure
        </span>
        <div className="engine push">
          <i
            className={
              "dot " +
              (checking || error
                ? "warning"
                : problem || session?.state === "ERROR"
                  ? "danger"
                  : "success")
            }
          />
          {checking
            ? "Checking Docker…"
            : error
              ? "Status unknown"
              : problem
                ? "Docker offline"
                : session?.state === "ERROR"
                  ? "Check lab"
                  : "Docker available"}
          <button
            className="icon"
            title="Recheck Docker and session"
            disabled={busy || (!!working && !problem) || checking}
            onClick={recheck}
          >
            <RefreshCw />
          </button>
        </div>
      </div>
      {problem && (
        <p role="alert">
          Docker unavailable · {problem} Check the default local daemon and
          Compose v2.20+, then recheck Docker.
        </p>
      )}
      {error && (
        <div role="alert">
          {error}
          <button onClick={recheck}>Refresh session</button>
        </div>
      )}
      {level && <Objective level={level} done={completed} />}
      {session === undefined && !error && (
        <p role="status">Checking local sessions…</p>
      )}
      {session?.state === "REMOVED" && (
        <p className="passed" role="status">
          Project removed
        </p>
      )}
      {session !== undefined &&
        (!s ? (
          <div className="lab-picker">
            {labs
              .filter((l) => !level || level.lab === l.id)
              .map((l) => (
                <section key={l.id}>
                  <div className="lab-art">
                    <Hardware kind={l.id === "first" ? "server" : "router"} />
                  </div>
                  <div className="lab-info">
                    <h2>{l.name}</h2>
                    <p>{l.description}</p>
                    <small>
                      <Container />
                      {l.id === "first" ? "1 container" : "3 containers"} ·
                      Nginx
                    </small>
                    <button
                      className="primary"
                      disabled={unavailable || session === undefined}
                      onClick={() => action("start", l.id)}
                    >
                      <Play />
                      Start {l.name.toLowerCase()}
                    </button>
                  </div>
                </section>
              ))}
          </div>
        ) : (
          <>
            {level && s.lab !== level.lab && (
              <p className="notice">
                Remove the active project to start this level's load balancing
                lab.
              </p>
            )}
            <section className="lab">
              <div className="panel-title">
                <h2>
                  <Container />
                  {active?.name}
                </h2>
                <span
                  className={
                    "badge " +
                    (state === "READY"
                      ? "good"
                      : s.state === "ERROR"
                        ? "bad"
                        : "pending")
                  }
                  role="status"
                >
                  {state}
                </span>
                <button
                  disabled={unavailable}
                  className="push icon"
                  title="Refresh status"
                  onClick={() => action("status")}
                >
                  <RefreshCw />
                </button>
              </div>
              <div className="lab-details">
                <p>{active?.description}</p>
                <small>
                  Project <code>cf-{s.id}</code>
                </small>
                {s.error && (
                  <p role="alert">
                    {s.error} Refresh status after fixing the problem, or remove
                    this project.
                  </p>
                )}
                {ready && s.checkedAt > 0 && (
                  <small>
                    Container state and local port checked at{" "}
                    {new Date(s.checkedAt).toLocaleTimeString()}. Send a request
                    to verify HTTP.
                  </small>
                )}
                {s.state === "INTERRUPTED" && (
                  <p className="notice">
                    Refresh status to reconnect or remove the interrupted
                    project.
                  </p>
                )}
                {(working || busy) && (
                  <div className="status" role="status">
                    <LoaderCircle className="spin" />
                    {activity[s.operation || pending] ?? "Updating session"}…
                  </div>
                )}
                {ready && !problem && (
                  <div className="containers">
                    {s.containers
                      .split("\n")
                      .filter(Boolean)
                      .map((line) => (
                        <span key={line} className="status">
                          <i
                            className={
                              "dot " +
                              (line.endsWith(" running")
                                ? "success"
                                : "warning")
                            }
                          />
                          {line}
                        </span>
                      ))}
                  </div>
                )}
              </div>
              <fieldset disabled={unavailable}>
                {ready && (
                  <div className="row wrap">
                    <select
                      aria-label="Request count"
                      value={count}
                      onChange={(e) => amount(+e.target.value)}
                    >
                      {[1, 2, 4, 6, 10].map((n) => (
                        <option key={n} value={n}>
                          {n} GET
                        </option>
                      ))}
                    </select>
                    <button className="primary" onClick={() => action("send")}>
                      <Send />
                      Send requests
                    </button>
                    {s.lab === "balance" && (
                      <button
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
                  </div>
                )}
                <div className="row wrap">
                  <button onClick={() => action("reset")}>
                    <RotateCcw />
                    Reset lab
                  </button>
                  <button className="cleanup" onClick={() => action("remove")}>
                    <Trash2 />
                    Stop &amp; remove
                  </button>
                </div>
              </fieldset>
            </section>
            <div className="lab-output">
              <section className="samples">
                <div className="panel-title">
                  <h2>
                    <Activity />
                    Latest batch
                  </h2>
                  <span className="tag push">Measured</span>
                </div>
                {s.samples.length ? (
                  <Samples samples={s.samples} />
                ) : (
                  <div className="empty">
                    {working
                      ? "Waiting for the current operation to finish…"
                      : ready
                        ? "Send requests to inspect real HTTP responses."
                        : "Check session status before sending a batch."}
                  </div>
                )}
              </section>
              {s.lab === "balance" && (
                <section className="checklist">
                  <div className="panel-title">
                    <h2>Recovery checklist</h2>
                  </div>
                  {(
                    [
                      [s.sawA && s.sawB, "Observe A and B"],
                      [s.failedOver, "Serve via A with B stopped"],
                      [s.recovered, "Observe B after restart"],
                    ] as const
                  ).map(([done, text]) => (
                    <div
                      className={"status " + (done ? "success" : "")}
                      key={text}
                    >
                      {done ? <CircleCheck /> : <Circle />}
                      {text} ({done ? "done" : "pending"})
                    </div>
                  ))}
                  <small>
                    Allow two seconds for Nginx to retry B after restarting it.
                  </small>
                  {level && (
                    <button
                      className="primary"
                      disabled={
                        !s.recovered ||
                        unavailable ||
                        s.state !== "READY" ||
                        completed
                      }
                      onClick={() => action("validate")}
                    >
                      Validate recovery
                    </button>
                  )}
                </section>
              )}
            </div>
          </>
        ))}
      <p className="requirements">
        Requires local Docker Engine and Compose v2.20+. Start and reset may
        download the pinned Nginx image. Remove your project when finished.
      </p>
    </div>
  );
}
function Samples({ samples }: { samples: Session["samples"] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>HTTP status</th>
          <th>Response</th>
          <th>Latency</th>
        </tr>
      </thead>
      <tbody>
        {samples.map((r, i) => (
          <tr key={i}>
            <td className={r.status === 200 ? "success" : "danger"}>
              {r.status || "Network error"}
            </td>
            <td>{r.body}</td>
            <td>{r.ms.toFixed(2)} ms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
