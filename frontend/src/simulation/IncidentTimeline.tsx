import { memo, useMemo } from "react";
import { eventName, incidents, delay } from "./incidents";
import { causes, type Step, type Infrastructure } from "../model";

const MarkerOptions = memo(function MarkerOptions({
  events,
}: {
  events: Infrastructure[];
}) {
  return (
    <>
      {events.map((e) => (
        <option key={e.seq} value={e.seq + 1}>
          {e.timeMs} ms · {e.server} · {eventName(e)}
        </option>
      ))}
    </>
  );
});
export function Markers({
  events,
  go,
  index,
}: {
  events: Step[];
  go: (at: number) => void;
  index: number;
}) {
  const markers = useMemo(
    () => events.filter((e): e is Infrastructure => e.request === null),
    [events],
  );
  const changes = useMemo(
    () => markers.filter((e) => e.type !== "HEALTH_PROBE"),
    [markers],
  );
  if (!markers.length) return null;
  return (
    <div className="markers">
      <select
        aria-label="Incident markers and probes"
        value={events[index - 1]?.request === null ? index : ""}
        onChange={(e) => go(+e.target.value)}
      >
        <option value="" disabled>
          Jump to probe or change
        </option>
        <MarkerOptions events={markers} />
      </select>
      <div className="changes">
        {changes.map((e) => (
          <button
            key={e.seq}
            className={
              e.type === "SERVER_DOWN"
                ? "danger"
                : e.type === "SERVER_UP"
                  ? "success"
                  : "accent"
            }
            aria-current={index === e.seq + 1}
            onClick={() => go(e.seq + 1)}
          >
            {e.timeMs} ms · {e.server} {eventName(e)}
          </button>
        ))}
      </div>
    </div>
  );
}
export function IncidentPanel({
  events,
  go,
}: {
  events: Step[];
  go?: (i: number) => void;
}) {
  const windows = useMemo(() => incidents(events), [events]);
  const missing = events.filter(
    (e) => e.type === "REQUEST_FAILED" && !e.server,
  );
  function link(e: Step, text: string) {
    return go ? (
      <button key={e.seq} onClick={() => go(e.seq + 1)}>
        {text}
      </button>
    ) : (
      <span key={e.seq}>{text}</span>
    );
  }
  return (
    <div className="incident-list">
      {!windows.length && (
        <small>No physical failures during observation.</small>
      )}
      {windows.map((w) => (
        <section key={w.down.seq}>
          <strong>{w.server}</strong>
          <div className="row wrap">
            {[w.down, w.excluded, w.up, w.readmitted].map(
              (e) => e && link(e, eventName(e) + " · " + e.timeMs + " ms"),
            )}
          </div>
          <div>
            Detection delay · {delay(w)}
            <br />
            Recovery delay · {delay(w, true)}
          </div>
          <div className="row wrap">
            {w.lost.length
              ? w.lost.map((e) =>
                  link(e, "#" + e.request + " " + causes[e.payload.reason]),
                )
              : "No assigned losses"}
          </div>
        </section>
      ))}
      {missing.length > 0 && (
        <div className="row wrap">
          <strong>No eligible server</strong>
          {missing.map((e) =>
            link(e, "#" + e.request + " · " + e.timeMs + " ms"),
          )}
        </div>
      )}
    </div>
  );
}
