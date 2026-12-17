import {
  LockKeyhole,
  Check,
  ArrowRight,
  RotateCcw,
  FlaskConical,
  Workflow,
  Flag,
} from "lucide-react";
import type { Scenario } from "./model";
export type Level = {
  id: string;
  title: string;
  objective: string;
  prerequisites: string[];
  initial: Scenario | null;
  allowed: string[];
  hint: string;
  explanation: string;
  lab?: string;
};
export type Progress = Record<string, boolean>;
export function Campaign({
  levels,
  progress,
  start,
  reset,
  problem,
}: {
  levels: Level[];
  progress: Progress;
  start: (l: Level) => void;
  reset: () => void;
  problem: string;
}) {
  const count = levels.filter((l) => progress[l.id]).length;
  return (
    <div className="page course">
      <div className="title">
        <h1>Cloud Fundamentals</h1>
        <button className="push" disabled={!count && !problem} onClick={reset}>
          <RotateCcw />
          Reset progress
        </button>
      </div>
      {problem && (
        <p role="alert">
          {problem} Back up your files before resetting progress.
        </p>
      )}
      <div className="progress">
        <strong>
          {count} of {levels.length} levels complete
        </strong>
        <div className="meter">
          <div
            className="accent"
            style={{ width: (100 * count) / levels.length + "%" }}
          />
        </div>
      </div>
      <div className="levels">
        {levels.map((l, i) => {
          const needs = l.prerequisites.filter((k) => !progress[k]),
            locked = needs.length > 0,
            done = progress[l.id];
          return (
            <section
              key={l.id}
              className={done ? "finished" : locked ? "locked" : "available"}
            >
              <div className="marker">
                {done ? <Check /> : String(i + 1).padStart(2, "0")}
              </div>
              <div>
                <h2>
                  {l.title}
                  <span className="tag">
                    {l.initial ? <Workflow /> : <FlaskConical />}
                    {l.initial ? "Simulation" : "Real lab"}
                  </span>
                </h2>
                <p>{l.objective}</p>
                {locked ? (
                  <small>
                    Requires{" "}
                    {needs
                      .map((k) => levels.find((level) => level.id === k)?.title)
                      .join(", ")}
                  </small>
                ) : done ? (
                  <small className="success">Complete</small>
                ) : null}
              </div>
              <button
                className={locked || done ? "" : "primary"}
                disabled={locked || !!problem}
                onClick={() => start(l)}
              >
                {locked ? (
                  <>
                    <LockKeyhole />
                    Locked
                  </>
                ) : done ? (
                  <>
                    <RotateCcw />
                    Replay
                  </>
                ) : (
                  <>
                    {l.initial ? "Start level" : "Open lab"}
                    <ArrowRight />
                  </>
                )}
              </button>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function Objective({
  level,
  done,
  children,
}: {
  level: Level;
  done: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className="objective">
      <div>
        <h2>
          <Flag />
          {level.title}
        </h2>
        <p>{level.objective}</p>
        <details>
          <summary>Hint</summary>
          {level.hint}
        </details>
      </div>
      {children}
      {done && (
        <div className="passed" role="status">
          <strong>Level complete</strong> · {level.explanation}
        </div>
      )}
    </section>
  );
}
