import type { Scenario, Run } from "../model";
import { policies } from "../model";
import { display, same } from "../shared/ui";
import { metricValues } from "../simulation/Analysis";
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
  const values = metricValues(right);
  const delta =
    left.p95Ms !== null && right.p95Ms !== null
      ? right.p95Ms - left.p95Ms
      : null;
  return (
    <div className="comparison stack">
      <p className={controlled ? "success" : "notice"}>
        {controlled
          ? "Same arrivals and server configuration. Only the routing policy changed."
          : diff.length
            ? "Different inputs · " +
              diff.join(", ") +
              ". Multiple settings can affect results."
            : "Same workload and routing policy."}
      </p>
      <div className="pair">
        {[a, b].map((r, i) => (
          <button key={r.id} className="record" onClick={() => choose(r)}>
            <strong>
              {i ? "B" : "A"} · {policies[r.scenario.policy]}
            </strong>
            <small>P95 latency</small>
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
            {metricValues(left).map(([label, v], i) => (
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
          (a.scenario.servers.some(
            (n) => n.serviceMs !== a.scenario.servers[0].serviceMs,
          )
            ? "Equal turns can fill a slower worker’s queue. Weighted routing changes the share according to each weight."
            : "Round robin rotates through workers. Smooth weighted routing uses relative weights.")}
      </p>
      <Distribution runs={[a, b]} />
    </div>
  );
}
