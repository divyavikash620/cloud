import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  Minus,
  Plus,
  Scan,
  Maximize,
  Minimize,
  Check,
  CircleX,
  HeartPulse,
  AlertTriangle,
  ShieldOff,
  Clock3,
} from "lucide-react";
import { healthLabel } from "./incidents";
import { Hardware } from "../shared/Hardware";
import { policies, type Snapshot, type Scenario, type Step } from "../model";

export type Selection =
  | { kind: "source" | "router" }
  | { kind: "server"; id: string };
type Props = {
  scenario: Scenario;
  snapshot: Snapshot;
  event?: Step;
  playing: boolean;
  select: (target: Selection) => void;
  selected?: Selection;
  label: string;
  speed: number;
  expand: () => void;
  expanded: boolean;
};
function Queue({ ids, capacity }: { ids: number[]; capacity: number }) {
  return (
    <span className="fifo">
      <span>
        Queue {ids.length}/{capacity}
      </span>
      {capacity > 4 ? (
        <meter
          min={0}
          max={capacity}
          value={ids.length}
          aria-label="Waiting requests"
        />
      ) : (
        Array.from({ length: capacity }, (_, i) => (
          <span key={ids[i] ?? "slot" + i} className={ids[i] ? "occupied" : ""}>
            {ids[i] ? "#" + ids[i] : ""}
          </span>
        ))
      )}
    </span>
  );
}
export function Topology({
  scenario: s,
  snapshot,
  event: e,
  playing,
  select,
  selected,
  label,
  speed,
  expand,
  expanded,
}: Props) {
  const [zoom, setZoom] = useState(100);
  const viewport = useRef<HTMLDivElement>(null);
  const nodes = snapshot.nodes;
  const source = e?.type === "REQUEST_ARRIVED",
    routed = e?.type === "REQUEST_ROUTED";
  const count = s.arrivals?.length ?? s.traffic!.count;
  const [size, resize] = useState({ width: 0, height: 0 });
  const narrow = size.width > 0 && size.width < 612;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([box]) =>
      resize({ width: box.contentRect.width, height: box.contentRect.height }),
    );
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);
  const dense =
    nodes.length >= 4 || (s.version === 2 && size.height < nodes.length * 136);
  const minWidth = narrow ? 322 : 615;
  const minHeight = Math.max(
    narrow ? 228 : 158,
    nodes.length * (s.version === 2 ? (dense ? 94 : 136) : dense ? 77 : 108),
  );
  function fit(reset = false) {
    const el = viewport.current!;
    setZoom(
      reset
        ? 100
        : Math.floor(
            100 *
              Math.min(
                1,
                el.clientHeight / minHeight,
                el.clientWidth / minWidth,
              ),
          ),
    );
    el.scrollTo(0, 0);
  }
  const routes = [
    narrow ? "M170 144V456" : "M135 300H406",
    ...nodes.map((_, i) => {
      const y = (600 * (i + 0.5)) / nodes.length;
      if (narrow) return "M170 456H320C460 456 312 " + y + " 440 " + y + "H700";
      return "M406 300H510C610 300 540 " + y + " 650 " + y + "H820";
    }),
  ];
  return (
    <div className="topology" data-playing={playing}>
      <div className="map-head row">
        <span className="tag">{label}</span>
        <div className="zoom row push">
          <button
            className="icon"
            title="Zoom out"
            disabled={zoom <= 80}
            onClick={() => setZoom(Math.max(80, zoom - 20))}
          >
            <Minus />
          </button>
          <button className="icon" title="Reset zoom" onClick={() => fit(true)}>
            {zoom}%
          </button>
          <button
            className="icon"
            title="Zoom in"
            disabled={zoom >= 160}
            onClick={() => setZoom(Math.min(160, zoom + 20))}
          >
            <Plus />
          </button>
          <button className="icon" title="Fit to view" onClick={() => fit()}>
            <Scan />
          </button>
          {document.fullscreenEnabled && (
            <button
              className="icon"
              title={expanded ? "Exit fullscreen" : "Fullscreen"}
              onClick={expand}
            >
              {expanded ? <Minimize /> : <Maximize />}
            </button>
          )}
        </div>
      </div>
      <div className="map-scroll" ref={viewport}>
        <div
          className="extent"
          style={{
            width: (Math.max(size.width, minWidth) * zoom) / 100,
            height: (Math.max(size.height, minHeight) * zoom) / 100,
          }}
        >
          <div
            className={
              "map" + (dense ? " dense" : "") + (narrow ? " narrow" : "")
            }
            style={
              {
                transform: "scale(" + zoom / 100 + ")",
                width: 10000 / zoom + "%",
                height: 10000 / zoom + "%",
                "--tick": 350 / speed + "ms",
              } as CSSProperties
            }
          >
            <svg
              className="routes"
              viewBox="0 0 1000 600"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {routes.map((d, i) => {
                const active = i === 0 ? source : nodes[i - 1].id === e?.server;
                const travel = active && (source || routed);
                return (
                  <g
                    key={i}
                    className={
                      active
                        ? e?.type === "REQUEST_REJECTED"
                          ? "danger"
                          : source
                            ? "blue"
                            : "accent"
                        : ""
                    }
                  >
                    <path
                      d={d}
                      fill="none"
                      stroke="currentColor"
                      vectorEffect="non-scaling-stroke"
                      strokeWidth={active ? 2.6 : 1.6}
                    />
                    {travel && (
                      <circle
                        key={e?.seq}
                        className="token"
                        r="9"
                        style={{ offsetPath: 'path("' + d + '")' }}
                        fill="currentColor"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
            <button
              className={"source device " + (source ? "hot" : "")}
              aria-label="Inspect traffic"
              aria-pressed={selected?.kind === "source"}
              onClick={() => select({ kind: "source" })}
            >
              <Hardware kind="source" />
              <strong>Traffic</strong>
              <small>
                {snapshot.arrived} / {Number.isFinite(count) ? count : "—"}{" "}
                arrived
              </small>
            </button>
            <button
              className={"router device " + (routed ? "hot" : "")}
              aria-label="Inspect load balancer"
              aria-pressed={selected?.kind === "router"}
              onClick={() => select({ kind: "router" })}
            >
              <Hardware kind="router" />
              <strong>Load balancer</strong>
              <small>{policies[s.policy]}</small>
            </button>
            {nodes.map((n, i) => {
              const current = e?.server === n.id;
              const Status = n.up
                ? n.eligible
                  ? HeartPulse
                  : Clock3
                : n.eligible
                  ? AlertTriangle
                  : ShieldOff;
              return (
                <button
                  key={n.id}
                  aria-label={
                    "Inspect " +
                    n.id +
                    (s.version === 2
                      ? ", " +
                        healthLabel(n) +
                        ", active " +
                        (n.active ? 1 : 0) +
                        ", queue " +
                        n.queue +
                        ", failed " +
                        n.failed
                      : "")
                  }
                  aria-pressed={
                    selected?.kind === "server" && selected.id === n.id
                  }
                  className={
                    "worker device " +
                    (s.version === 2
                      ? "incident-worker " +
                        (!n.up ? "offline " : !n.eligible ? "pending " : "")
                      : "") +
                    (current ? "hot " : "") +
                    (current && e?.type === "REQUEST_REJECTED" ? "reject" : "")
                  }
                  style={{ top: (100 * (i + 0.5)) / nodes.length + "%" }}
                  onClick={() => select({ kind: "server", id: n.id })}
                >
                  <span className="worker-head row">
                    <Hardware kind="server" />
                    <b>{n.id}</b>
                    <span
                      className={"push " + (n.active ? "serving" : "muted")}
                    >
                      {n.active ? "Busy #" + n.active : "Idle"}
                    </span>
                  </span>
                  {s.version === 2 && (
                    <span className="row health-state">
                      <Status />
                      {healthLabel(n)}
                    </span>
                  )}
                  <Queue
                    ids={snapshot.waiting.get(n.id)!}
                    capacity={
                      Number.isInteger(n.capacity) && n.capacity > 0
                        ? n.capacity
                        : 0
                    }
                  />
                  <span className="row totals">
                    <Check />
                    {n.completed} done <CircleX />
                    {n.rejected} rejected{" "}
                    {s.version === 2 && <span>{n.failed} failed</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
