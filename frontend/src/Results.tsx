import { useRef, useLayoutEffect } from "react";
import {
  Activity,
  ListTree,
  Gauge,
  CheckCircle2,
  CircleX,
  Timer,
  Layers2,
  Clock3,
} from "lucide-react";
import { type Step, type Metrics } from "./model";
export const display = (n: number | null, unit = "") =>
  n === null ? "—" : Number(n.toFixed(1)) + unit;

export function RunMetrics({ m }: { m?: Metrics }) {
  return (
    <section className="results">
      <div className="panel-title">
        <h2>
          <Activity />
          Run metrics
        </h2>
        <span className="tag push">Simulated</span>
      </div>
      {m ? (
        <>
          <div className="metrics">
            {(
              [
                [
                  "Completed",
                  m.completed,
                  " / " + m.arrived,
                  CheckCircle2,
                  "success",
                ],
                [
                  "Rejected",
                  m.rejected,
                  "",
                  CircleX,
                  m.rejected ? "danger" : "",
                ],
                [
                  "Throughput",
                  display(m.throughputRps),
                  m.throughputRps == null ? "" : " r/s",
                  Gauge,
                  "accent",
                ],
                [
                  "Avg latency",
                  display(m.avgLatencyMs),
                  m.avgLatencyMs == null ? "" : " ms",
                  Clock3,
                  "",
                ],
                [
                  "P95 latency",
                  display(m.p95Ms),
                  m.p95Ms == null ? "" : " ms",
                  Timer,
                  "",
                ],
                ["Peak queue", m.maxQueue, "", Layers2, ""],
              ] as const
            ).map(([key, value, unit, Icon, color]) => (
              <div key={key} className={color}>
                <div className="metric-name">
                  <Icon />
                  {key}
                </div>
                <strong>
                  {value}
                  <small>{unit}</small>
                </strong>
              </div>
            ))}
          </div>
          <div className="usage">
            <h3>Server utilization</h3>
            {m.servers.map((n) => (
              <div
                key={n.id}
                title={n.completed + " completed · " + n.rejected + " rejected"}
              >
                <span>{n.id}</span>
                <div className="meter">
                  <div
                    style={{ width: (n.utilization ?? 0) * 100 + "%" }}
                    className={
                      n.utilization != null && n.utilization > 0.9
                        ? "warning"
                        : "accent"
                    }
                  />
                </div>
                <span>
                  {display(
                    n.utilization === null ? null : n.utilization * 100,
                    "%",
                  )}
                </span>
                <small>{n.assigned} routed</small>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="empty">Run a simulation to measure the full workload.</p>
      )}
    </section>
  );
}
const types: Record<string, [string, string]> = {
  REQUEST_ARRIVED: ["Request arrived", "blue"],
  REQUEST_QUEUED: ["Request queued", "warning"],
  REQUEST_ROUTED: ["Request routed", "violet"],
  REQUEST_REJECTED: ["Request rejected", "danger"],
  SERVICE_STARTED: ["Service started", "accent"],
  SERVICE_COMPLETED: ["Service completed", "success"],
};
export function EventStream({
  events,
  index,
  go,
}: {
  events: Step[];
  index: number;
  go: (n: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [index]);
  return (
    <section className="trace">
      <div className="panel-title">
        <h2>
          <ListTree />
          Event stream
        </h2>
        <span className="muted push">Latest first</span>
      </div>
      <div className="event-cols columns">
        <span>Time</span>
        <span>Event</span>
        <span>Request</span>
        <span>Server</span>
      </div>
      <div
        className="events"
        ref={list}
        role="group"
        aria-label="Use up and down arrows to browse events, Enter to seek"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const button = e.target as HTMLButtonElement;
          const next =
            e.key === "ArrowDown"
              ? button.nextElementSibling
              : button.previousElementSibling;
          if (next instanceof HTMLButtonElement) next.focus();
        }}
      >
        {!index && (
          <p className="empty">
            {events.length
              ? "Press play or step forward to see events."
              : "No events to display."}
          </p>
        )}
        {events
          .slice(Math.max(0, index - 100), index)
          .reverse()
          .map((e, row) => {
            const [title, tone] = types[e.type];
            return (
              <button
                type="button"
                key={e.seq}
                tabIndex={row === 0 ? 0 : -1}
                className="event-cols"
                onClick={() => go(e.seq + 1)}
                title={"Seek to event " + (e.seq + 1)}
              >
                <span>{e.timeMs} ms</span>
                <span className={tone}>
                  <i className="dot" />
                  {title}
                </span>
                <span>#{e.request}</span>
                <span>{e.server ?? "—"}</span>
              </button>
            );
          })}
      </div>
    </section>
  );
}
