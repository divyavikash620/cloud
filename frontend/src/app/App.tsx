import { useState, useEffect } from "react";
import { go, Shell, useRoute } from "./Shell";
import { useEnvironment, type Environment } from "./environment";
import { usePreferences, type Preferences } from "./preferences";
import { Loading, Notice } from "../shared/ui";
import { Home } from "../learning/Home";
import { Academy } from "../learning/Academy";
import { Mission } from "../learning/Mission";
import type { Level } from "../learning/content";
import { useWorkbench } from "../simulation/useWorkbench";
import { Playground } from "../simulation/Playground";
import { useLab, type LabState } from "../lab/useLab";
import { Lab } from "../lab/Lab";
import { Experiments } from "../experiments/Experiments";
import { Settings } from "./Settings";
import type { Run } from "../model";

export function App() {
  const env = useEnvironment(),
    route = useRoute(),
    prefs = usePreferences(),
    lab = useLab(env);
  return (
    <Shell route={route} env={env} prefs={prefs} labStatus={lab.state}>
      {!env.course ? (
        <section className="empty stack">
          {env.error ? (
            <>
              <Notice>{env.error}</Notice>
              <button onClick={env.refresh}>Reconnect</button>
            </>
          ) : (
            <Loading>Loading workspace…</Loading>
          )}
        </section>
      ) : (
        <Workspace {...{ env, prefs, route, lab }} />
      )}
    </Shell>
  );
}
type Props = {
  env: Environment;
  prefs: Preferences;
  route: ReturnType<typeof useRoute>;
  lab: LabState;
};
function Workspace({ env, prefs, route, lab }: Props) {
  const presets = env.course!.presets;
  const work = useWorkbench(
    presets.unequal,
    "unequal",
    true,
    !!env.caps && !env.caps.engineError,
  );
  const target = route.mission
    ? env.levels.find(
        (l) =>
          l.id === route.part &&
          l.prerequisites.every((k) => env.progress[k]) &&
          !env.progressError,
      )
    : undefined;
  const [active, setActive] = useState<Level | undefined>(target);
  const [attempt, newAttempt] = useState(0);
  const [saved, setSaved] = useState(false);
  function start(level: Level) {
    if (
      active &&
      active !== level &&
      !saved &&
      !confirm("Leave the current mission and discard its practice draft?")
    )
      return;
    if (active === level && saved) newAttempt((n) => n + 1);
    setActive(level);
    setSaved(false);
    go("mission/" + level.id);
  }
  useEffect(() => {
    if (target && target !== active) {
      if (
        active &&
        !saved &&
        !confirm("Switch missions and discard your current practice draft?")
      )
        go("mission/" + active.id);
      else {
        setActive(target);
        setSaved(false);
      }
    }
  }, [target]);
  const visible = !!active && target === active;
  const resume = saved ? undefined : active;
  function restore(r: Run) {
    if (work.load(r.scenario, "Saved run", r)) go("playground");
  }
  function sample() {
    if (work.load(presets.incident, "incident", undefined, true))
      go("playground");
  }
  const page = route.page;
  return (
    <>
      {env.error && page !== "settings" && (
        <div className="notice row">
          {env.error}
          <button onClick={env.refresh}>Reconnect</button>
        </div>
      )}
      {page === "home" && <Home {...{ env, resume, sample }} />}
      {page === "academy" && !visible && (
        <Academy {...{ env, resume, start }} />
      )}
      {active && (
        <Mission
          key={active.id + attempt}
          {...{ env, lab, prefs, visible, start, saved, setSaved }}
          level={active}
          exit={() => {
            setActive(undefined);
            go("academy");
          }}
        />
      )}
      {page === "playground" && <Playground {...{ env, prefs, work }} />}
      {page === "cloudlab" && <Lab {...{ lab, env }} />}
      {page === "experiments" && <Experiments restore={restore} />}
      {page === "settings" && (
        <Settings
          {...{ env, prefs, lab }}
          reset={async () => {
            await env.reset();
            setActive(undefined);
          }}
        />
      )}
    </>
  );
}
