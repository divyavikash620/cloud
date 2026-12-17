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
  const { levels, progress, next, progressError } = env;
  const [id, choose] = useState((resume ?? next ?? levels[0]).id);
  const chapters = env.course!.chapters;
  const chapter = chapters.find((c) => c.levels.includes(id))!;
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
          <p>
            Follow a request from its first server through failure and recovery.
          </p>
        </div>
        <a className="btn" href="#/settings">
          Manage progress
        </a>
      </header>
      {progressError && (
        <Notice>{progressError} Check Settings to restore progress.</Notice>
      )}
      <div className="chapters" role="group" aria-label="Learning chapters">
        {chapters.map((c, i) => {
          const count = c.levels.filter((k) => progress[k]).length;
          const first = c.levels.find((k) => !progress[k]) ?? c.levels[0];
          return (
            <button
              key={c.id}
              className="chapter panel row"
              aria-pressed={c === chapter}
              onClick={() =>
                choose(
                  resume && c.levels.includes(resume.id) ? resume.id : first,
                )
              }
            >
              <span className="peak">
                <Flag />
              </span>
              <span className="chapter-copy">
                <span className="eyebrow">Chapter 0{i + 1}</span>
                <span className="chapter-title">{c.title}</span>
                <progress
                  aria-label={c.title + " completion"}
                  value={count}
                  max={c.levels.length}
                />
              </span>
              <strong>
                {count} / {c.levels.length}
                <small>completed</small>
              </strong>
            </button>
          );
        })}
      </div>
      <div className="academy-grid">
        <ol className="path">
          {levels
            .filter((l) => chapter.levels.includes(l.id))
            .map((l) => {
              const i = levels.indexOf(l);
              const locked = l.prerequisites.some((k) => !progress[k]),
                done = progress[l.id];
              return (
                <li
                  key={l.id}
                  className={done ? "finished" : locked ? "locked" : "open"}
                >
                  <button
                    aria-pressed={l.id === id}
                    onClick={() => choose(l.id)}
                  >
                    <span className="marker">{done ? <Check /> : i + 1}</span>
                    <span className="lesson-title">
                      <strong>{l.title}</strong>
                      <small>
                        {lessons[l.id].topic}
                        {l.conditions.labRecovered ? " · Docker" : ""}
                      </small>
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
            <span className="eyebrow">
              Mission {String(index + 1).padStart(2, "0")}
            </span>
            <span className="tag">
              {level.conditions.labRecovered
                ? level.initial
                  ? "Simulation + Docker"
                  : "Docker required"
                : "Simulation"}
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
