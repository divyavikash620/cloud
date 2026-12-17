import { useState } from "react";
import {
  Flag,
  Check,
  LockKeyhole,
  ArrowRight,
  ChevronRight,
} from "lucide-react";
import { MissionArt } from "../shared/Illustrations";
import { lessons, type Level } from "./content";
import type { Environment } from "../app/environment";
import { Notice } from "../shared/ui";
export function Academy({
  env,
  resume,
  start,
}: {
  env: Environment;
  resume?: Level;
  start: (l: Level) => void;
}) {
  const { levels, count, progress, next, progressError } = env;
  const [id, choose] = useState((resume ?? next ?? levels[0]).id);
  const level = levels.find((l) => l.id === id)!;
  const index = levels.indexOf(level);
  const selected = lessons[id];
  const needs = level.prerequisites.filter((k) => !progress[k]);
  const action =
    resume?.id === id
      ? "Continue mission"
      : progress[id]
        ? "Replay mission"
        : "Start mission";
  return (
    <div className="page academy">
      <header className="heading">
        <div>
          <h1>Learning path</h1>
          <p>From your first request to a real load-balanced system.</p>
        </div>
        <a className="btn" href="#/settings">
          Manage progress
        </a>
      </header>
      {progressError && (
        <Notice>{progressError} Check Settings to restore progress.</Notice>
      )}
      <div className="chapter panel row">
        <div className="peak">
          <Flag />
        </div>
        <div className="chapter-copy">
          <span className="eyebrow">Chapter 01</span>
          <h2>Cloud Fundamentals</h2>
          <progress
            aria-label="Mission completion"
            value={count}
            max={levels.length}
          />
        </div>
        <strong>
          {count} / {levels.length}
          <small>completed</small>
        </strong>
      </div>
      <div className="academy-grid">
        <ol className="path">
          {levels.map((l, i) => {
            const locked = l.prerequisites.some((k) => !progress[k]),
              done = progress[l.id];
            return (
              <li
                key={l.id}
                className={done ? "finished" : locked ? "locked" : "open"}
              >
                <button aria-pressed={l.id === id} onClick={() => choose(l.id)}>
                  <span className="marker">{done ? <Check /> : i + 1}</span>
                  <span className="lesson-title">
                    <strong>{l.title}</strong>
                    <small>{lessons[l.id].topic}</small>
                  </span>
                  {done ? (
                    <span className="tag success">Completed</span>
                  ) : locked ? (
                    <LockKeyhole aria-label="Locked" className="muted" />
                  ) : (
                    <span className="tag accent">
                      {resume?.id === l.id ? "In progress" : "Up next"}
                    </span>
                  )}
                  <ChevronRight />
                </button>
              </li>
            );
          })}
        </ol>
        <section className="preview panel stack" aria-label="Mission preview">
          <MissionArt id={id} />
          <div className="row">
            <span className="eyebrow">Mission 0{index + 1}</span>
            <span className="tag">
              {level.initial ? "Simulation" : "Real lab"}
            </span>
          </div>
          <h2>{level.title}</h2>
          <p>
            {selected.title} {selected.key}
          </p>
          <div>
            <h3 className="row">
              <Flag /> Challenge
            </h3>
            <p>{level.objective}</p>
          </div>
          {level.prerequisites.length > 0 && (
            <small>
              Requires{" "}
              {level.prerequisites
                .map((k) => levels.find((l) => l.id === k)?.title)
                .join(", ")}
            </small>
          )}
          <button
            className="primary"
            disabled={!!needs.length || !!progressError}
            onClick={() => start(level)}
          >
            {needs.length ? (
              <>
                <LockKeyhole />
                Locked
              </>
            ) : (
              <>
                {action}
                <ArrowRight />
              </>
            )}
          </button>
        </section>
      </div>
    </div>
  );
}
