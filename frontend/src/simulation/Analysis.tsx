import { useState, useLayoutEffect, useRef } from "react";
import { Tabs, display } from "../shared/ui";
import type { Metrics, Step, Snapshot } from "../model";

export const descriptions: Record<string, string> = {
  REQUEST_ARRIVED: "Arrived",
  REQUEST_ROUTED: "Routed",
  SERVICE_STARTED: "Service started",
  SERVICE_COMPLETED: "Completed",
  REQUEST_QUEUED: "Queued",
  REQUEST_REJECTED: "Rejected",
};
export function describe(e: Step) {
  return (
    "#" +
    e.request +
    " · " +
    descriptions[e.type] +
    (e.server ? " · " + e.server : "")
  );
}
export const metricValues = (m: Metrics) =>
  [
    ["Completed", m.completed + " / " + m.arrived],
    ["Rejected", m.rejected],
    ["Throughput", display(m.throughputRps, " r/s")],
    ["Avg latency", display(m.avgLatencyMs, " ms")],
    ["P95 latency", display(m.p95Ms, " ms")],
    ["Peak queue", m.maxQueue],
  ] as const;
export function MetricsPanel({ m }: { m: Metrics }) {
  return (
    <div className="metric-panel">
      <div className="figures">
        {metricValues(m).map(([label, value], i) => (
          <div key={label}>
            <small>{label}</small>
            <strong
              className={
                i === 1 && m.rejected ? "danger" : i === 0 ? "success" : ""
              }
            >
              {value}
            </strong>
          </div>
        ))}
      </div>
      <div className="util row wrap">
        {m.servers.map((n) => (
          <span className="row" key={n.id}>
            {n.id}
            {n.utilization !== null && (
              <meter aria-label={n.id + " utilization"} value={n.utilization} />
            )}
            {display(n.utilization === null ? null : n.utilization * 100, "%")}{" "}
            utilization
          </span>
        ))}
      </div>
    </div>
  );
}
export function Analysis({
  metrics,
  events,
  index,
  go,
  snapshot,
}: {
  metrics?: Metrics;
  events: Step[];
  index: number;
  go: (i: number) => void;
  snapshot: Snapshot;
}) {
  const [tab, set] = useState<"Metrics" | "Event trace" | "Requests">(
    "Metrics",
  );
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>("[aria-current=true]");
    if (box && item) {
      if (
        item.offsetTop < box.scrollTop ||
        item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight
      )
        box.scrollTop = item.offsetTop - box.clientHeight / 2;
    } else if (box) box.scrollTop = 0;
  }, [tab, index]);
  return (
    <section className="dock panel">
      <div className="row wrap">
        <Tabs
          items={["Metrics", "Event trace", "Requests"] as const}
          label="Analysis"
          active={tab}
          onSelect={set}
        />
        <span className="muted push">
          {tab === "Metrics"
            ? "Final run results"
            : tab === "Requests"
              ? "At current step"
              : "Select an event to seek"}
        </span>
      </div>
      <div className="dock-body" role="tabpanel" aria-label={tab} ref={list}>
        {!metrics ? (
          <p className="muted">Run this draft to see recorded data.</p>
        ) : tab === "Metrics" ? (
          <MetricsPanel m={metrics} />
        ) : !events.length ? (
          <p>No events to display.</p>
        ) : tab === "Requests" ? (
          !snapshot.arrived ? (
            <p>No arrivals at this step.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  {[
                    "Request",
                    "State",
                    "Server",
                    "Arrival",
                    "Service start",
                    "Completion",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {snapshot.requests.map((r) => (
                  <tr key={r.id}>
                    <td>#{r.id}</td>
                    <td>{r.state}</td>
                    <td>{r.server ?? "—"}</td>
                    <td>{r.arrival} ms</td>
                    <td>{r.start === undefined ? "—" : r.start + " ms"}</td>
                    <td>
                      {r.completed === undefined ? "—" : r.completed + " ms"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (
          <div className="events">
            {events.slice(Math.max(0, index - 100), index + 50).map((e) => (
              <button
                type="button"
                title={"Seek to event " + (e.seq + 1)}
                aria-current={e.seq + 1 === index}
                key={e.seq}
                onClick={() => go(e.seq + 1)}
                onKeyDown={(ev) => {
                  if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
                  ev.preventDefault();
                  const button = ev.currentTarget;
                  const next =
                    ev.key === "ArrowDown"
                      ? button.nextElementSibling
                      : button.previousElementSibling;
                  if (next instanceof HTMLElement) next.focus();
                }}
              >
                <span>{e.seq + 1}</span>
                <time>{e.timeMs} ms</time>
                <b>{descriptions[e.type]}</b>
                <span>#{e.request}</span>
                <span>{e.server ?? "—"}</span>
                <span>
                  {e.payload.queueDepth !== null
                    ? "Queue " + e.payload.queueDepth
                    : "Incoming"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
