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
}: {
  levels: Level[];
  progress: Progress;
  start: (l: Level) => void;
  reset: () => void;
}) {
  return (
    <>
      <div className="title">
        <h1>Cloud Fundamentals</h1>
        <button className="push" onClick={reset}>
          Reset progress
        </button>
      </div>
      <div className="levels">
        {levels.map((l, i) => {
          const locked = !l.prerequisites.every((k) => progress[k]);
          return (
            <section key={l.id}>
              <h3>
                Level 0{i + 1} ·{" "}
                {progress[l.id]
                  ? "Complete"
                  : locked
                    ? "Locked"
                    : l.initial
                      ? "Simulation"
                      : "Real lab"}
              </h3>
              <h2>{l.title}</h2>
              <p>{l.objective}</p>
              <button disabled={locked} onClick={() => start(l)}>
                {progress[l.id] ? "Replay" : locked ? "Locked" : "Start level"}
              </button>
            </section>
          );
        })}
      </div>
    </>
  );
}
