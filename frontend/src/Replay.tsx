import { useState, useEffect, useRef } from "react";
import { Play, Pause, StepForward, StepBack, RotateCcw } from "lucide-react";
import { type Scenario, type Run } from "./model";
import { Topology } from "./Topology";
import { RunMetrics, EventStream } from "./Results";

export function Replay({
  draft,
  run,
  select,
}: {
  draft: Scenario;
  run?: Run;
  select: (i: number) => void;
}) {
  const events = run?.result.events ?? [],
    len = events.length;
  const [index, seek] = useState(run?.id ? len : Math.floor(len * 0.45)),
    [playing, play] = useState(false),
    [speed, setSpeed] = useState(1);
  const panel = useRef<HTMLElement>(null);
  const [fullscreenError, warn] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (index >= len) {
      play(false);
      return;
    }
    const tick = setTimeout(
      () => seek((current) => Math.min(len, current + 1)),
      400 / speed,
    );
    return () => clearTimeout(tick);
  }, [index, playing, speed, len]);
  useEffect(() => {
    function sync() {
      setExpanded(document.fullscreenElement === panel.current);
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  function go(n: number) {
    play(false);
    seek(Math.min(len, Math.max(0, Math.trunc(n))));
  }
  async function expand() {
    warn(false);
    try {
      if (expanded) await document.exitFullscreen();
      else await panel.current?.requestFullscreen();
    } catch {
      warn(true);
    }
  }
  async function inspect(i: number) {
    if (expanded) await expand();
    select(i);
  }
  return (
    <div className="replay">
      <section className="network" data-playing={playing} ref={panel}>
        {fullscreenError && (
          <p role="alert">Fullscreen could not be changed in this browser.</p>
        )}
        <Topology
          scenario={run?.scenario ?? draft}
          draft={draft}
          events={events}
          index={index}
          label={run ? (run.id ? "Recorded run" : "Sample replay") : "Draft"}
          inspect={inspect}
          expanded={expanded}
          expand={expand}
        />
        <div className="controls">
          <button
            type="button"
            className="icon"
            title="Reset replay"
            disabled={!len}
            onClick={() => go(0)}
          >
            <RotateCcw />
          </button>
          <button
            type="button"
            className="icon"
            title="Step back"
            disabled={!index}
            onClick={() => go(index - 1)}
          >
            <StepBack />
          </button>
          <button
            type="button"
            className="primary play"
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
            className="icon"
            title="Step forward"
            disabled={index === len}
            onClick={() => go(index + 1)}
          >
            <StepForward />
          </button>
          <input
            type="range"
            aria-label="Event index"
            aria-valuetext={
              index +
              " of " +
              len +
              " events, " +
              (events[index - 1]?.timeMs ?? 0) +
              " ms"
            }
            min="0"
            max={len}
            value={index}
            disabled={!len}
            style={{
              background:
                "linear-gradient(to right, var(--accent) " +
                (len ? (100 * index) / len : 0) +
                "%,var(--track) 0)",
            }}
            onChange={(e) => go(+e.target.value)}
          />
          <span className="mono">
            {index} <span className="muted">/ {len}</span>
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
        <RunMetrics m={run?.result.metrics} />
        <EventStream events={events} index={index} go={go} />
      </div>
    </div>
  );
}
