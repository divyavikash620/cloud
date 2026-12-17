import { eventName, healthLabel } from "./incidents";
import { IncidentPanel } from "./IncidentTimeline";
import { causes } from "../model";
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
  if (e.request === null)
    return (
      e.server +
      " · " +
      eventName(e) +
      (e.type === "HEALTH_PROBE"
        ? " · " +
          healthLabel(e.payload) +
          " · streak " +
          (e.payload.failures || e.payload.successes)
        : "")
    );
  if (e.type === "REQUEST_FAILED")
    return (
      "#" +
      e.request +
      " · " +
      eventName(e) +
      (e.server ? " · " + e.server : "")
    );
  return (
    "#" +
    e.request +
    " · " +
    descriptions[e.type] +
    (e.server ? " · " + e.server : "")
  );
}
export const metricValues = (m: Metrics, incident = m.failed !== undefined) =>
  [
    ["Completed", m.completed + " / " + m.arrived],
    ["Rejected", m.rejected],
    ...(incident
      ? ([
          ["Failed", m.failed ?? "—"],
          [
            "Success rate",
            m.successRate == null ? "—" : display(m.successRate * 100, "%"),
          ],
        ] as const)
      : []),
    ["Throughput", display(m.throughputRps, " r/s")],
    ["Avg latency", display(m.avgLatencyMs, " ms")],
    ["P95 latency", display(m.p95Ms, " ms")],
    ["Peak queue", m.maxQueue],
  ] as const;
export function MetricsPanel({ m }: { m: Metrics }) {
  return (
    <div className="metric-panel">
      <div
        className={"figures" + (m.failed !== undefined ? " reliability" : "")}
      >
        {metricValues(m).map(([label, value], i) => (
          <div key={label}>
            <small>{label}</small>
            <strong
              className={
                (i === 1 && m.rejected) || (label === "Failed" && m.failed)
                  ? "danger"
                  : i === 0
                    ? "success"
                    : ""
              }
            >
              {value}
            </strong>
          </div>
        ))}
      </div>
      {m.failureReasons && (
        <div className="reasons row wrap">
          <span>{m.durationMs} ms · latency uses completions only</span>
          {Object.entries(m.failureReasons).map(([key, n]) => (
            <span key={key}>
              {causes[key as keyof typeof causes]} <b>{n}</b>
            </span>
          ))}
        </div>
      )}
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
  incident,
  metrics,
  events,
  index,
  go,
  snapshot,
}: {
  incident: boolean;
  metrics?: Metrics;
  events: Step[];
  index: number;
  go: (i: number) => void;
  snapshot: Snapshot;
}) {
  const [tab, set] = useState<
    "Metrics" | "Event trace" | "Requests" | "Incidents"
  >("Metrics");
  const [filter, change] = useState("All events");
  const [offset, page] = useState(0);
  const filtered =
    filter === "All events"
      ? events
      : events.filter((e) =>
          filter === "Infrastructure"
            ? e.request === null
            : filter === "Failures"
              ? e.type === "REQUEST_FAILED"
              : filter === "Probes"
                ? e.type === "HEALTH_PROBE"
                : e.request !== null,
        );
  const from = filter === "All events" ? Math.max(0, index - 100) : offset;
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
          items={
            incident
              ? (["Metrics", "Event trace", "Requests", "Incidents"] as const)
              : (["Metrics", "Event trace", "Requests"] as const)
          }
          label="Analysis"
          active={tab}
          onSelect={set}
        />
        {tab === "Event trace" && (
          <div className="filters row">
            <select
              aria-label="Filter events"
              value={filter}
              onChange={(e) => {
                change(e.target.value);
                page(0);
              }}
            >
              {[
                "All events",
                "Infrastructure",
                "Probes",
                "Failures",
                "Requests",
              ].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            {filter !== "All events" && filtered.length > 150 && (
              <>
                <button disabled={!offset} onClick={() => page(offset - 150)}>
                  Previous
                </button>
                <button
                  disabled={offset + 150 >= filtered.length}
                  onClick={() => page(offset + 150)}
                >
                  Next
                </button>
              </>
            )}
          </div>
        )}
        <span className="muted push">
          {tab === "Metrics" || tab === "Incidents"
            ? "Full-run results"
            : tab === "Requests"
              ? "Current replay state"
              : "Select an event to seek"}
        </span>
      </div>
      <div className="dock-body" role="tabpanel" aria-label={tab} ref={list}>
        {!metrics ? (
          <p className="muted">Run this draft to see recorded data.</p>
        ) : tab === "Metrics" ? (
          <MetricsPanel m={metrics} />
        ) : tab === "Incidents" ? (
          <IncidentPanel events={events} go={go} />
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
                    "Terminal time",
                    ...(incident ? ["Outcome detail"] : []),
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
                    <td>{display(r.completed ?? r.ended ?? null, " ms")}</td>
                    {incident && (
                      <td>
                        {r.reason ? (
                          <button onClick={() => go(r.last + 1)}>
                            {causes[r.reason]}
                          </button>
                        ) : r.state === "Rejected" ? (
                          "Queue full"
                        ) : (
                          "—"
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : (
          <div className="events">
            {!filtered.length && <p>No matching events.</p>}
            {filtered
              .slice(from, filter === "All events" ? index + 50 : from + 150)
              .map((e) => (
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
                  <b>
                    {e.request === null || e.type === "REQUEST_FAILED"
                      ? eventName(e)
                      : descriptions[e.type]}
                  </b>
                  <span>{e.request === null ? "—" : "#" + e.request}</span>
                  <span>{e.server ?? "—"}</span>
                  <span>
                    {e.request === null
                      ? e.type === "HEALTH_PROBE"
                        ? "Streak " +
                          (e.payload.failures || e.payload.successes)
                        : e.payload.eligible
                          ? "Eligible"
                          : "Ineligible"
                      : e.payload.queueDepth !== null
                        ? "Queue " + e.payload.queueDepth
                        : e.type === "REQUEST_FAILED"
                          ? "Unassigned"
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
