import type { Scenario, Run } from "../model";
import { policies } from "../model";
import { display, same } from "../shared/ui";
import { metricValues } from "../simulation/Analysis";
import { IncidentPanel } from "../simulation/IncidentTimeline";
import { Play } from "lucide-react";

function arrivals(s: Scenario) {
  return (
    s.arrivals ??
    Array.from(
      { length: s.traffic!.count },
      (_, i) => i * s.traffic!.intervalMs,
    )
  );
}
export function differences(a: Scenario, b: Scenario) {
  const diff: string[] = [];
  if (!same(arrivals(a), arrivals(b))) diff.push("arrival times or count");
  if (a.servers.length !== b.servers.length) diff.push("server count");
  const fields = ["id", "serviceMs", "weight", "capacity"] as const;
  const labels = {
    id: "server identity or order",
    serviceMs: "service time",
    weight: "weight",
    capacity: "queue capacity",
  };
  for (const k of fields)
    if (a.servers.some((n, i) => b.servers[i] && n[k] !== b.servers[i][k]))
      diff.push(labels[k]);
  if (a.version !== b.version)
    diff.push("scenario version and observation model");
  if (a.version === 2 && b.version === 2) {
    if (a.observationEndMs !== b.observationEndMs)
      diff.push("observation window");
    if (
      !same(
        a.faults.map((f) => [f.timeMs, f.action, f.serverId]),
        b.faults.map((f) => [f.timeMs, f.action, f.serverId]),
      )
    )
      diff.push("fault schedule");
    const x = a.healthChecks,
      y = b.healthChecks;
    if (
      x.enabled !== y.enabled ||
      x.intervalMs !== y.intervalMs ||
      x.failureThreshold !== y.failureThreshold ||
      x.recoveryThreshold !== y.recoveryThreshold
    )
      diff.push("health checks");
  }
  return diff;
}
export function Distribution({ runs }: { runs: Run[] }) {
  const names = Array.from(
    new Set(runs.flatMap((r) => r.scenario.servers.map((n) => n.id))),
  );
  const max = Math.max(
    1,
    ...runs.flatMap((r) => r.result.metrics.servers.map((n) => n.assigned)),
  );
  return (
    <div className="distribution stack">
      <h3>Request assignments</h3>
      {names.map((name) => (
        <div key={name} className="bar-group">
          <code>{name}</code>
          <div>
            {runs.map((r, i) => {
              const n = r.result.metrics.servers.find((n) => n.id === name);
              return (
                <div key={r.id} className="row">
                  <small>
                    {runs.length > 1 ? String.fromCharCode(65 + i) + " · " : ""}
                    {policies[r.scenario.policy]}
                  </small>
                  <div className="track">
                    <div
                      style={{ width: (100 * (n?.assigned ?? 0)) / max + "%" }}
                    />
                  </div>
                  <b>{n?.assigned ?? "—"}</b>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <small>Includes rejected requests. Each bar uses the same scale.</small>
    </div>
  );
}
export function IncidentDetails({ run: r }: { run: Run }) {
  const s = r.scenario;
  if (s.version === 1) return null;
  const h = s.healthChecks;
  return (
    <>
      <small>
        Observation {s.observationEndMs} ms · Probes{" "}
        {h.enabled ? "enabled" : "disabled"} · {h.intervalMs} ms interval · fail
        after {h.failureThreshold}, recover after {h.recoveryThreshold}
      </small>
      <IncidentPanel events={r.result.events} />
    </>
  );
}
export function Comparison({
  a,
  b,
  choose,
}: {
  a: Run;
  b: Run;
  choose: (r: Run) => void;
}) {
  const diff = differences(a.scenario, b.scenario);
  const left = a.result.metrics,
    right = b.result.metrics;
  const controlled = !diff.length && a.scenario.policy !== b.scenario.policy;
  const changed =
    a.scenario.policy === b.scenario.policy
      ? diff
      : ["routing policy", ...diff];
  const incident = a.scenario.version === 2 || b.scenario.version === 2;
  const health = changed.length === 1 && changed[0] === "health checks";
  const values = metricValues(right, incident);
  const delta =
    left.p95Ms !== null && right.p95Ms !== null
      ? right.p95Ms - left.p95Ms
      : null;
  return (
    <div className="comparison stack">
      <p className={controlled || health ? "success" : "notice"}>
        {controlled
          ? "Same arrivals and server configuration. Only the routing policy changed."
          : health
            ? "Only health checks changed. Arrivals, routing policy, servers, faults and observation window match."
            : changed.length
              ? (changed.length > 1
                  ? "Multi-factor comparison"
                  : "Different inputs") +
                " · " +
                changed.join(", ") +
                ". Consider these differences when interpreting results."
              : "Same configuration and routing policy."}
      </p>
      <div className="pair">
        {[a, b].map((r, i) => (
          <button key={r.id} className="record" onClick={() => choose(r)}>
            <strong>
              {i ? "B" : "A"} · {policies[r.scenario.policy]}
            </strong>
            <small>
              {r.result.metrics.completed} completed ·{" "}
              {r.result.metrics.failed ?? "—"} failed
            </small>
            <small>P95 · completed only</small>
            <b>{display(r.result.metrics.p95Ms, " ms")}</b>
            <span className="row">
              <Play /> View replay
            </span>
          </button>
        ))}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Final results</th>
              <th>A · {policies[a.scenario.policy]}</th>
              <th>B · {policies[b.scenario.policy]}</th>
            </tr>
          </thead>
          <tbody>
            {metricValues(left, incident).map(([label, v], i) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{v}</td>
                <td>{values[i][1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {delta === null
          ? "P95 unavailable for this comparison."
          : delta === 0
            ? "P95 was identical."
            : "Run B’s P95 was " +
              Math.abs(delta) +
              " ms " +
              (delta < 0 ? "lower" : "higher") +
              "."}{" "}
        {controlled &&
          ([a, b].some((r) => r.scenario.policy === "leastOutstanding")
            ? "Least outstanding counts active and waiting requests, independent of service speed."
            : a.scenario.servers.some(
                  (n) => n.serviceMs !== a.scenario.servers[0].serviceMs,
                )
              ? "Equal turns can fill a slower worker’s queue. Weighted routing changes the share according to each weight."
              : "Round robin rotates through workers. Smooth weighted routing uses relative weights.")}
      </p>
      {incident &&
        [a, b].map((r, i) => (
          <div key={r.id} className="stack">
            <strong>
              {i ? "B" : "A"} · {policies[r.scenario.policy]} · v
              {r.scenario.version}
            </strong>
            <IncidentDetails run={r} />
            <details>
              <summary>Inspect inputs</summary>
              <pre>{JSON.stringify(r.scenario, null, 2)}</pre>
            </details>
          </div>
        ))}
      <Distribution runs={[a, b]} />
    </div>
  );
}
