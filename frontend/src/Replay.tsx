import { useState, useEffect } from "react";
import {
  Activity,
  Network,
  Server,
  Play,
  Pause,
  StepForward,
  StepBack,
  RotateCcw,
  GitFork,
  ChartNoAxesColumn,
  ListTree,
} from "lucide-react";
import { type Scenario, type Run, policies, replay } from "./model";
export const display = (n: number | null, unit = "") =>
  n === null ? "—" : Number(n.toFixed(1)) + unit;
export function Replay({
  draft,
  run,
  select,
}: {
  draft: Scenario;
  run?: Run;
  select: (i: number) => void;
}) {
  const events = run?.result.events || [],
    len = events.length,
    s = run?.scenario || draft,
    m = run?.result.metrics;
  const [index, seek] = useState(run?.id ? len : Math.floor(len * 0.45)),
    [playing, play] = useState(false),
    [speed, setSpeed] = useState(1);
  const step = events[index - 1],
    { nodes, arrived } = replay(s, events, index);
  useEffect(() => {
    if (!playing) return;
    if (index >= len) {
      play(false);
      return;
    }
    const tick = setTimeout(() => seek(index + 1), 400 / speed);
    return () => clearTimeout(tick);
  }, [index, playing, speed, len]);
  function go(n: number) {
    play(false);
    seek(n);
  }
  const h = Math.max(320, 106 * nodes.length),
    y = h / 2;
  return (
    <div className="view">
      <section className="network">
        <div className="bar">
          <h2>
            <Network />
            Infrastructure
          </h2>
          <span className="badge">
            {run ? (run.id ? "Recorded run" : "Sample replay") : "Draft"}
          </span>
          <span className="push mono">{step?.timeMs ?? 0} ms</span>
        </div>
        <div className="grid">
          <svg viewBox={"0 0 840 " + h} role="group" aria-label="Traffic flow">
            <defs>
              <pattern
                id="dots"
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="1" cy="1" r="1" fill="#243040" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#dots)" />
            <path
              d={"M205 " + y + "h108"}
              className={"wire " + (step ? "lit" : "")}
            />
            <path d={"M306 " + (y - 5) + "l7 5 -7 5"} className="arrow" />
            {nodes.map((n, i) => {
              const cy = y + (i - (nodes.length - 1) / 2) * 106,
                hot = step?.server === n.id;
              return (
                <g key={n.id}>
                  <path
                    d={`M509 ${y} C573 ${y},557 ${cy},614 ${cy}`}
                    className={"wire " + (hot ? "lit" : "")}
                  />
                  <path d={`M607 ${cy - 5}l7 5 -7 5`} className="arrow" />
                  <g
                    className="node"
                    tabIndex={0}
                    role="button"
                    aria-label={"Inspect " + n.id}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") select(i);
                    }}
                    onClick={() => select(i)}
                    transform={`translate(615,${cy - 43})`}
                  >
                    <rect
                      width="192"
                      height="86"
                      rx="9"
                      className={hot ? "hot" : ""}
                    />
                    <Server x={14} y={15} size={20} color="#55D6CE" />
                    <text
                      x="43"
                      y="30"
                      textLength={n.id.length > 14 ? 132 : undefined}
                      lengthAdjust="spacingAndGlyphs"
                    >
                      {n.id}
                    </text>
                    <circle
                      cx="173"
                      cy="20"
                      r="4"
                      fill={n.active ? "#43D392" : "#516078"}
                    />
                    <text x="14" y="54" className="sub">
                      {n.active ? "Serving #" + n.active : "Idle"} · {n.queue}{" "}
                      queued
                    </text>
                    <text x="14" y="72" className="sub">
                      {n.completed} done · {n.rejected} rejected
                    </text>
                  </g>
                </g>
              );
            })}
            {[
              {
                x: 33,
                icon: Activity,
                label: "Traffic",
                sub: arrived + " arrived",
                color: "#80A9FF",
                width: 171,
              },
              {
                x: 314,
                icon: GitFork,
                label: "Load balancer",
                sub: policies[s.policy],
                color: "#55D6CE",
                width: 194,
              },
            ].map(({ x, icon: Icon, label, sub, color, width }) => (
              <g
                key={x}
                transform={`translate(${x},${y - 41})`}
                className="node"
              >
                <rect rx="9" width={width} height="82" />
                <Icon x="16" y="17" size={22} color={color} />
                <text x="46" y="34">
                  {label}
                </text>
                <text x="16" y="61" className="sub">
                  {sub}
                </text>
              </g>
            ))}
          </svg>
        </div>
        <div className="controls">
          <button
            type="button"
            title="Reset replay"
            disabled={!len}
            onClick={() => go(0)}
          >
            <RotateCcw />
          </button>
          <button
            type="button"
            title="Step back"
            disabled={!index}
            onClick={() => go(index - 1)}
          >
            <StepBack />
          </button>
          <button
            type="button"
            className="primary"
            title={playing ? "Pause" : "Play"}
            disabled={!len}
            onClick={() => {
              if (index === len) seek(0);
              play(!playing);
            }}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <button
            type="button"
            title="Step forward"
            disabled={index === len}
            onClick={() => go(index + 1)}
          >
            <StepForward />
          </button>
          <input
            type="range"
            aria-label="Event index"
            min="0"
            max={len}
            value={index}
            disabled={!len}
            onChange={(e) => go(+e.target.value)}
          />
          <span className="mono">
            {index} / {len}
          </span>
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => setSpeed(+e.target.value)}
          >
            {[0.5, 1, 2, 4, 8].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
      </section>
      <div className="bottom">
        <section>
          <div className="bar">
            <h2>
              <ChartNoAxesColumn />
              Run metrics
            </h2>
            <span className="badge">Simulated</span>
          </div>
          {m ? (
            <>
              <div className="metrics">
                {[
                  ["Completed", m.completed + " / " + m.arrived],
                  ["Rejected", m.rejected],
                  ["Throughput", display(m.throughputRps, " r/s")],
                  ["Avg latency", display(m.avgLatencyMs, " ms")],
                  ["P95 latency", display(m.p95Ms, " ms")],
                  ["Peak queue", m.maxQueue],
                ].map(([key, value]) => (
                  <div key={key}>
                    <small>{key}</small>
                    <strong
                      className={key === "Rejected" && value ? "warn" : ""}
                    >
                      {value}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="usage">
                {m.servers.map((n) => (
                  <div key={n.id}>
                    <span>{n.id}</span>
                    <meter min="0" max="1" value={n.utilization ?? 0} />
                    <span>
                      {display(
                        n.utilization === null ? null : n.utilization * 100,
                        "%",
                      )}{" "}
                      busy · {n.assigned} routed
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p>Run the draft to see final metrics.</p>
          )}
        </section>
        <section>
          <div className="bar">
            <h2>
              <ListTree />
              Event stream
            </h2>
            <small className="push">Latest 100</small>
          </div>
          <div className="events" key={index}>
            {!index && <p>No events applied.</p>}
            {events
              .slice(Math.max(0, index - 100), index)
              .reverse()
              .map((e) => (
                <button
                  type="button"
                  key={e.seq}
                  onClick={() => go(e.seq + 1)}
                  title={"Seek to event " + (e.seq + 1)}
                >
                  <span>{e.timeMs} ms</span>
                  <b className={e.type === "REQUEST_REJECTED" ? "warn" : ""}>
                    {e.type.toLowerCase().replace("_", " ")}
                  </b>
                  <span>
                    #{e.request} {e.server}
                  </span>
                </button>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
