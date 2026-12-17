import { useEffect, useState, useRef } from "react";
import { api, draftError, message, type Run, type Scenario } from "../model";
import { same } from "../shared/ui";
export function useWorkbench(
  initial: Scenario,
  name: string,
  preview = false,
  engineReady = true,
) {
  const [draft, setDraft] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [preset, setPreset] = useState(name);
  const [run, show] = useState<Run>();
  const [previous, setPrevious] = useState<Run>();
  const [comparison, setComparison] = useState<Run[]>();
  const [revision, bump] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const [server, select] = useState(0);
  const [sample, requestSample] = useState(preview);
  const generation = useRef(0);
  const issue = draftError(draft);
  const changed = !same(draft, baseline);
  const dirty = !!run && !same(draft, run.scenario);
  const unsaved = run?.id ? dirty : changed;
  useEffect(() => {
    if (!sample || !engineReady) return;
    let active = true;
    api<Run>("preview", baseline)
      .then((r) => {
        if (active) {
          show(r);
          requestSample(false);
        }
      })
      .catch((e) => {
        if (active) {
          report(message(e));
          requestSample(false);
        }
      });
    return () => {
      active = false;
    };
  }, [sample, baseline, engineReady]);
  function edit(s: Scenario) {
    setDraft(s);
    report("");
    setComparison(undefined);
  }
  function reset() {
    edit(baseline);
    bump((n) => n + 1);
    select(0);
  }
  function load(s: Scenario, label: string, r?: Run, withSample = false) {
    if (busy || (unsaved && !confirm("Replace the unsaved playground draft?")))
      return false;
    setPreset(label);
    edit(s);
    setBaseline(s);
    show(r);
    requestSample(withSample);
    setPrevious(undefined);
    bump((n) => n + 1);
    select(0);
    return true;
  }
  function choose(r: Run) {
    show(r);
    setDraft(r.scenario);
    report("");
    bump((n) => n + 1);
  }
  async function execute(both?: string) {
    if (issue || busy || sample) return;
    const stamp = ++generation.current;
    report("");
    setBusy(true);
    setComparison(undefined);
    try {
      const a = await api<Run>("simulations", draft);
      if (stamp !== generation.current) return;
      if (run?.id) setPrevious(run);
      show(a);
      if (both)
        try {
          const other =
            both === "health" && draft.version === 2
              ? {
                  ...draft,
                  healthChecks: {
                    ...draft.healthChecks,
                    enabled: !draft.healthChecks.enabled,
                  },
                }
              : {
                  ...draft,
                  policy:
                    both === "policy"
                      ? draft.policy === "weighted"
                        ? "roundRobin"
                        : "weighted"
                      : both,
                };
          const b = await api<Run>("simulations", other);
          if (stamp === generation.current) setComparison([a, b]);
        } catch (e) {
          report(
            "The first run was saved in Experiments (" +
              a.id +
              "). Comparison failed. " +
              message(e),
          );
        }
    } catch (e) {
      report(message(e));
    } finally {
      setBusy(false);
    }
  }
  return {
    draft,
    baseline,
    preset,
    run,
    comparison,
    setComparison,
    previous,
    revision,
    busy,
    error,
    server,
    select,
    issue,
    changed,
    dirty,
    unsaved,
    edit,
    reset,
    load,
    execute,
    choose,
    sample: sample && engineReady,
  };
}
export type Workbench = ReturnType<typeof useWorkbench>;
