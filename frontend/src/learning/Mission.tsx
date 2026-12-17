import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Flag,
  Lightbulb,
  LogOut,
  ChevronRight,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import type { Environment } from "../app/environment";
import type { Preferences } from "../app/preferences";
import { go } from "../app/Shell";
import { MissionArt } from "../shared/Illustrations";
import { lessons, type Level } from "./content";
import { useWorkbench } from "../simulation/useWorkbench";
import { Playground } from "../simulation/Playground";
import { Lab } from "../lab/Lab";
import type { LabState } from "../lab/useLab";
import { display, Notice } from "../shared/ui";
import { message } from "../model";
import { IncidentPanel } from "../simulation/IncidentTimeline";

type Props = {
  env: Environment;
  level: Level;
  lab: LabState;
  prefs: Preferences;
  visible: boolean;
  start: (level: Level) => void;
  exit: () => void;
  saved: boolean;
  setSaved: (done: boolean) => void;
};
const phases = ["Learn", "Predict", "Experiment", "Challenge", "Debrief"];
export function Mission({
  env,
  level,
  lab,
  prefs,
  visible,
  start,
  exit,
  saved,
  setSaved,
}: Props) {
  const [showLab, changeView] = useState(false);
  const [stage, move] = useState(0);
  const [answer, pick] = useState<number>();
  const [help, hint] = useState(0);
  const [failure, report] = useState("");
  const [checking, wait] = useState(false);
  const [outcome, record] = useState("");

  const work = useWorkbench(
    level.initial ?? env.course!.presets.unequal,
    level.title,
  );
  useEffect(() => {
    report("");
  }, [work.draft, work.run, lab.s?.id]);
  const index = env.levels.indexOf(level);
  const next = env.next?.prerequisites.includes(level.id)
    ? env.next
    : env.levels.find(
        (l) =>
          l.prerequisites.includes(level.id) &&
          l.prerequisites.every((k) => env.progress[k]),
      );
  const lesson = lessons[level.id];
  const sim = !!level.initial;
  const challenge = stage === 3;
  const both = sim && !!level.conditions.labRecovered;
  const practical =
    lab.ready &&
    lab.s?.lab === level.lab &&
    lab.s?.state === "READY" &&
    lab.s.recovered &&
    !lab.unavailable;
  function advance(i: number) {
    move(i);
    changeView(false);
    report("");
    window.scrollTo(0, 0);
  }
  async function validate() {
    wait(true);
    report("");
    try {
      const result = work.run?.result.metrics;
      await env.validate(
        level,
        both
          ? { run: work.run?.id, session: lab.s?.id }
          : sim
            ? { run: work.run?.id }
            : { session: lab.s?.id },
      );
      const prior = work.previous?.result.metrics;
      record(
        sim && result
          ? "Validated run · " +
              result.completed +
              " of " +
              result.arrived +
              " completed · " +
              result.rejected +
              " rejected" +
              (result.failed !== undefined
                ? " · " + result.failed + " failed"
                : "") +
              " · Peak queue " +
              result.maxQueue +
              " · P95 " +
              display(result.p95Ms, " ms") +
              (prior
                ? "\nPrevious attempt · " +
                  prior.completed +
                  " of " +
                  prior.arrived +
                  " completed · " +
                  prior.rejected +
                  " rejected" +
                  (prior.failed !== undefined
                    ? " · " + prior.failed + " failed"
                    : "") +
                  " · P95 " +
                  display(prior.p95Ms, " ms")
                : "")
          : "Verified A and B, a response from A during failure, and B after recovery.",
      );
      setSaved(true);
      advance(4);
    } catch (e) {
      report(message(e));
    } finally {
      wait(false);
    }
  }
  if (!visible) return null;
  const handsOn = stage === 2 || challenge;
  const canRun = answer !== undefined;
  const canValidate = sim
    ? !!work.run?.id && !work.dirty && !work.busy && (!both || practical)
    : practical;
  const tryAgain = () => {
    if (sim) work.load(level.initial!, level.title);
    setSaved(false);
    hint(0);
    pick(undefined);
    advance(0);
  };
  return (
    <div className={handsOn ? "mission working" : "mission page"}>
      <div className="mission-head row wrap">
        <h1>
          Mission {String(index + 1).padStart(2, "0")} <span>·</span>{" "}
          {level.title}
        </h1>
        <button
          className="icon push"
          title="Exit mission"
          disabled={checking || work.busy}
          onClick={() => {
            if (
              saved ||
              confirm(
                "Exit this mission? Unsaved practice and predictions will be lost. Active labs remain available in CloudLab.",
              )
            )
              exit();
          }}
        >
          <LogOut />
        </button>
      </div>
      <div className="phases row wrap" aria-label="Mission steps">
        {phases.map((p, i) => (
          <button
            key={p}
            aria-current={stage === i ? "step" : undefined}
            disabled={
              checking ||
              (i === 4 && !saved) ||
              (i >= 2 && i <= 3 && (!canRun || saved))
            }
            onClick={() => advance(i)}
          >
            <span>{i + 1}</span>
            {p}
            {i === 4 && !saved && <LockKeyhole />}
          </button>
        ))}
      </div>
      {!handsOn ? (
        <div className="lesson-grid">
          <article className="panel stack reading">
            {stage === 0 ? (
              <>
                <span className="eyebrow">Learn · {lesson.topic}</span>
                <h2>{lesson.title}</h2>
                <p>{lesson.body}</p>
                <MissionArt id={level.id} />
                <div className="takeaway">
                  <h3 className="row">
                    <Lightbulb /> Key takeaway
                  </h3>
                  {lesson.key}
                </div>
              </>
            ) : stage === 1 ? (
              <>
                <span className="eyebrow">Prediction · Practice only</span>
                <h2>{lesson.question}</h2>
                <p>
                  Make a prediction, then look for evidence in the{" "}
                  {sim ? "replay" : "HTTP responses"}.
                </p>
                {lesson.answers.map((a, i) => (
                  <label className="answer row" key={a}>
                    <input
                      type="radio"
                      name="prediction"
                      checked={answer === i}
                      onChange={() => pick(i)}
                    />
                    {a}
                  </label>
                ))}
                {canRun && <div className="takeaway">{lesson.reflection}</div>}
              </>
            ) : (
              <>
                <div className="row success passed" role="status">
                  <CheckCircle2 /> Mission complete
                </div>
                <h2>{level.title}</h2>
                <p>{level.explanation}</p>
                <div className="takeaway">{outcome}</div>
                {work.run?.scenario.version === 2 && (
                  <IncidentPanel events={work.run.result.events} />
                )}
                {both && (
                  <p>
                    CloudLab confirmed A and B in the baseline, A while B was
                    stopped and B after restart. Into Reality can use this same
                    verified session before removal.
                  </p>
                )}
                <h3>Your prediction</h3>
                <p>{lesson.answers[answer!]}</p>
                <p>{lesson.key}</p>
                {(!sim || both) && (
                  <a className="btn" href="#/cloudlab">
                    Return to CloudLab to remove the project <ArrowRight />
                  </a>
                )}
              </>
            )}
            <div className="row wrap lesson-actions">
              {stage === 4 ? (
                <>
                  <button onClick={tryAgain}>
                    <RotateCcw /> Replay mission
                  </button>
                  <button
                    className="primary push"
                    onClick={() => (next ? start(next) : go("academy"))}
                  >
                    {next ? "Next mission" : "View learning path"}{" "}
                    <ArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => (stage ? advance(0) : go("academy"))}>
                    <ArrowLeft />
                    {stage ? "Previous" : "Academy"}
                  </button>
                  <button
                    className="primary push"
                    disabled={stage === 1 && !canRun}
                    onClick={() => advance(saved ? 4 : stage + 1)}
                  >
                    {saved
                      ? "View debrief"
                      : stage === 0
                        ? "Make a prediction"
                        : sim
                          ? "Try in simulation"
                          : "Open real lab"}{" "}
                    <ArrowRight />
                  </button>
                </>
              )}
            </div>
          </article>
          <aside className="panel stack target">
            <h3 className="row">
              <Flag /> Mission objective
            </h3>
            <p>{level.objective}</p>
            <strong>
              {saved
                ? "Validated"
                : canRun
                  ? "Prediction recorded"
                  : "Awaiting prediction"}
            </strong>
            <small>
              {both
                ? "Both a saved simulation and measured Docker recovery are required."
                : "Completion requires a validated " +
                  (sim ? "simulation run." : "recovery sequence.")}
            </small>
          </aside>
        </div>
      ) : (
        <>
          <section className="brief row wrap">
            <Flag />
            <span>{level.objective}</span>
            {challenge ? (
              <>
                <button onClick={() => hint((n) => (n + 1) % 3)}>
                  {" "}
                  {help === 1 ? "More help" : help ? "Hide hint" : "Hint"}
                </button>
                <button
                  className="primary"
                  disabled={!canValidate || checking}
                  onClick={validate}
                >
                  {checking
                    ? "Checking…"
                    : sim
                      ? "Validate run"
                      : "Validate recovery"}
                </button>
              </>
            ) : (
              <button className="primary" onClick={() => advance(3)}>
                Go to challenge <ChevronRight />
              </button>
            )}
          </section>
          {both && challenge && (
            <div className="row wrap">
              <button aria-pressed={!showLab} onClick={() => changeView(false)}>
                Simulation ·{" "}
                {work.run?.id && !work.dirty ? "saved" : "run needed"}
              </button>
              <button aria-pressed={showLab} onClick={() => changeView(true)}>
                CloudLab · {practical ? "verified" : "evidence needed"}
              </button>
              <small>
                Into Reality shares this session. Keep it open until validation.
              </small>
            </div>
          )}
          {challenge && help > 0 && (
            <div className="notice">
              {help === 1 ? lesson.hint : level.hint}
            </div>
          )}
          {failure && <Notice>{failure}</Notice>}
          <div inert={checking} className="exercise">
            {sim && !showLab ? (
              <Playground {...{ env, prefs, work, level }} />
            ) : (
              <Lab {...{ env, lab }} mission />
            )}
          </div>
        </>
      )}
    </div>
  );
}
