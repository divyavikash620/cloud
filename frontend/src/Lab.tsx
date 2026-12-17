import { useEffect, useState } from "react";
import { api } from "./model";
import type { Level } from "./Campaign";
type Session = {
  id: string;
  lab: string;
  state: string;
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
  problem,
  level,
  validate,
  completed,
}: {
  problem?: string;
  level?: Level;
  validate: (data: object) => Promise<void>;
  completed: boolean;
}) {
  const [session, set] = useState<Session | null>(),
    [error, report] = useState(""),
    [count, amount] = useState(6),
    [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    api<{ session: Session | null }>("labs")
      .then((data) => {
        if (active) set(data.session);
      })
      .catch((e) => report(String(e)));
    return () => {
      active = false;
    };
  }, []);
  const working =
    session && ["STARTING", "WORKING", "REMOVING"].includes(session.state);
  useEffect(() => {
    if (!working) return;
    let active = true;
    const id = setTimeout(
      () =>
        api<Session>("lab-sessions/" + session.id)
          .then((s) => {
            if (active) set(s);
          })
          .catch((e) => report(String(e))),
      750,
    );
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [session, working]);
  async function action(name: string, lab?: string) {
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
      report(String(e));
    } finally {
      wait(false);
    }
  }
  const s = session?.state === "REMOVED" ? null : session;
  const ready = s && ["READY", "DEGRADED"].includes(s.state);
  return (
    <>
      <div className="title">
        <h1>CloudLab</h1>
        <span className="badge">Real infrastructure</span>
      </div>
      <p>
        Requires a local Docker Engine and Compose v2. Starting a lab can
        download the pinned Nginx image. Remove the project when finished.
      </p>
      {problem && (
        <p role="alert">
          Docker unavailable · {problem} Install Docker Engine with Compose v2,
          start the default local daemon and refresh.
        </p>
      )}
      {error && <p role="alert">{error} Reload to refresh session state.</p>}
      {session === undefined && !error && <p>Checking sessions…</p>}
      {level && (
        <section className="objective">
          <h2>{level.title}</h2>
          <p>{level.objective}</p>
          {completed && (
            <p className="passed">Level complete · {level.explanation}</p>
          )}
        </section>
      )}
      {session?.state === "REMOVED" && (
        <p className="passed">Project removed</p>
      )}
      {!s ? (
        <div className="levels">
          {labs
            .filter((l) => !level || level.lab === l.id)
            .map((l) => (
              <section key={l.id}>
                <h2>{l.name}</h2>
                <p>{l.description}</p>
                <button
                  className="primary"
                  disabled={!!problem || session === undefined || busy}
                  onClick={() => action("start", l.id)}
                >
                  Start {l.name.toLowerCase()}
                </button>
              </section>
            ))}
        </div>
      ) : (
        <section className="lab">
          <div className="bar">
            <h2>{labs.find((l) => l.id === s.lab)?.name}</h2>
            <span className="badge">{s.state}</span>
          </div>
          <p>
            Project <code>cf-{s.id}</code>
          </p>
          {s.error && <p role="alert">{s.error}</p>}
          <pre>{s.containers || "Awaiting container status"}</pre>
          <fieldset disabled={busy || !!working || !!problem}>
            <div className="row wrap">
              <button onClick={() => action("status")}>Refresh status</button>
              <button onClick={() => action("reset")}>Reset lab</button>
              <button onClick={() => action("remove")}>
                Stop &amp; remove
              </button>
            </div>
            {ready && (
              <>
                <div className="row wrap">
                  <select
                    aria-label="Request count"
                    value={count}
                    onChange={(e) => amount(+e.target.value)}
                  >
                    {[1, 2, 4, 6, 10].map((n) => (
                      <option value={n} key={n}>
                        {n} GET
                      </option>
                    ))}
                  </select>
                  <button className="primary" onClick={() => action("send")}>
                    Send requests
                  </button>
                  {s.lab === "balance" && (
                    <button
                      onClick={() => action(s.stopped ? "start-b" : "stop-b")}
                    >
                      {s.stopped ? "Restart B" : "Stop B"}
                    </button>
                  )}
                </div>
                {s.lab === "balance" && (
                  <>
                    <p>
                      Observe A and B ({s.sawA && s.sawB ? "done" : "pending"})
                      → Serve via A with B stopped (
                      {s.failedOver ? "done" : "pending"}) → Observe B after
                      restart ({s.recovered ? "done" : "pending"}). Allow two
                      seconds for Nginx to retry B.
                    </p>
                    {level && (
                      <button
                        disabled={!s.recovered}
                        onClick={() => action("validate")}
                      >
                        Validate recovery
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </fieldset>
          {s.samples.length > 0 && (
            <>
              <div className="bar">
                <h2>Latest batch</h2>
                <span className="badge">Measured</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>HTTP status</th>
                    <th>Response</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {s.samples.map((r, i) => (
                    <tr key={i}>
                      <td>{r.status || "Network error"}</td>
                      <td>{r.body}</td>
                      <td>{r.ms.toFixed(2)} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}
    </>
  );
}
