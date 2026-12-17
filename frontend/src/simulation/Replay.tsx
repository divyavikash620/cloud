import { Markers } from "./IncidentTimeline";
import { useState, useEffect, useRef, useMemo } from "react";
import { Play, Pause, StepForward, StepBack, RotateCcw } from "lucide-react";
import { speeds } from "../app/preferences";
import { traceAt, type Step } from "../model";
import { Topology, type Selection } from "./Topology";
import { Inspector } from "./Inspector";
import { Analysis, describe } from "./Analysis";
import type { Workbench } from "./useWorkbench";
import type { Level } from "../learning/content";
const empty: Step[] = [];
export function Replay({
  work: w,
  speed: initial,
  level,
}: {
  work: Workbench;
  speed: string;
  level?: Level;
}) {
  const run = w.run,
    s = run?.scenario ?? w.draft;
  const events = run?.result.events ?? empty,
    len = events.length;
  const [index, seek] = useState(run?.id ? len : Math.floor(len * 0.45));
  const [playing, play] = useState(false);
  const [speed, setSpeed] = useState(initial);
  const [expanded, expand] = useState(false);
  const [error, warn] = useState("");
  const panel = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<"Configure" | "Inspect">("Configure");
  const [selected, pick] = useState<Selection>({ kind: "source" });
  const snapshot = useMemo(() => traceAt(s, events, index), [s, events, index]);
  const current = events[index - 1];
  useEffect(() => {
    if (!playing) return;
    if (index >= len) {
      play(false);
      return;
    }
    const timer = setTimeout(
      () => seek((i) => Math.min(i + 1, len)),
      400 / +speed,
    );
    return () => clearTimeout(timer);
  }, [playing, speed, index, len]);
  useEffect(() => {
    function sync() {
      expand(document.fullscreenElement === panel.current);
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  async function full() {
    try {
      if (expanded) await document.exitFullscreen();
      else await panel.current?.requestFullscreen();
    } catch {
      warn("Fullscreen is unavailable in this browser.");
    }
  }
  function go(i: number) {
    play(false);
    seek(Math.max(0, Math.min(len, i)));
  }
  function inspect(target: Selection) {
    pick(target);
    setTab("Inspect");
    if (expanded) full();
    if (window.innerWidth < 1050)
      requestAnimationFrame(() =>
        document
          .querySelector(".inspector")
          ?.scrollIntoView({ block: "nearest" }),
      );
  }
  return (
    <div className="instruments">
      <section className="screen panel" ref={panel}>
        <Topology
          scenario={s}
          snapshot={snapshot}
          event={current}
          playing={playing}
          select={inspect}
          selected={tab === "Inspect" ? selected : undefined}
          speed={+speed}
          expand={full}
          expanded={expanded}
          label={run ? (run.id ? "Recorded run" : "Sample replay") : "Draft"}
        />
        <div className="playback">
          {s.version === 2 && <Markers {...{ events, index, go }} />}
          <div className="row step">
            <span className="eyebrow">Current replay state</span>
            <time>{current?.timeMs ?? 0} ms</time>
            <span
              className={
                current?.type === "REQUEST_REJECTED" ||
                current?.type === "REQUEST_FAILED"
                  ? "danger"
                  : ""
              }
            >
              {error ||
                (current
                  ? describe(current)
                  : len
                    ? "Before first event"
                    : "No events to display.")}
            </span>
          </div>
          <div className="row controls">
            <button
              title="Reset replay"
              className="icon"
              disabled={!len}
              onClick={() => go(0)}
            >
              <RotateCcw />
            </button>
            <button
              title="Step back"
              className="icon"
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              <StepBack />
            </button>
            <button
              className="primary"
              disabled={!len}
              title={playing ? "Pause" : "Play"}
              onClick={() => {
                if (index === len) seek(0);
                play(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button
              title="Step forward"
              className="icon"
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
              aria-valuetext={index + " of " + len + " events"}
              onChange={(e) => go(+e.target.value)}
            />
            <span className="mono">
              {index} / {len}
            </span>
            <select
              aria-label="Playback speed"
              value={speed}
              onChange={(e) => setSpeed(e.target.value)}
            >
              {[...speeds]
                .sort((a, b) => +a - +b)
                .map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
            </select>
          </div>
        </div>
      </section>
      <Inspector
        work={w}
        level={level}
        snapshot={snapshot}
        selection={selected}
        tab={tab}
        setTab={setTab}
      />
      <Analysis
        incident={s.version === 2}
        metrics={run?.result.metrics}
        {...{ events, index, go, snapshot }}
      />
    </div>
  );
}
