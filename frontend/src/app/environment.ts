import { useEffect, useState, useRef } from "react";
import { api, message, type Capabilities, type Scenario } from "../model";
import type { Level, Progress } from "../learning/content";

export function useEnvironment() {
  const [caps, setCaps] = useState<Capabilities>();
  const [checking, setChecking] = useState(true);
  const [error, report] = useState("");
  const [backend, setBackend] = useState(false);
  const [revision, setRevision] = useState(0);
  const [course, setCourse] = useState<{
    levels: Level[];
    presets: Record<string, Scenario>;
  }>();
  const [progress, update] = useState<Progress>({});
  const [progressError, setProgressError] = useState("");
  const busy = useRef(false);
  async function refresh() {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    report("");
    try {
      await api("health");
      setBackend(true);
      if (!course) {
        const [campaign, presets] = await Promise.all([
          api<{ levels: Level[] }>("campaigns"),
          api<Record<string, Scenario>>("scenarios"),
        ]);
        try {
          update(await api("progress"));
          setProgressError("");
        } catch (e) {
          setProgressError(message(e));
        }
        setCourse({ levels: campaign.levels, presets });
      }
      setCaps(await api("capabilities"));
      setRevision((x) => x + 1);
    } catch (e) {
      setBackend(false);
      setCaps(undefined);
      report(message(e));
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }
  useEffect(() => {
    refresh();
    function offline() {
      setBackend(false);
      report(
        "Connection lost. Check the local server and refresh diagnostics.",
      );
      setCaps(undefined);
    }
    window.addEventListener("forge-offline", offline);
    return () => window.removeEventListener("forge-offline", offline);
  }, []);
  async function validate(level: Level, body: object) {
    update(await api("challenges/" + level.id + "/validate", body));
  }
  async function reset() {
    update(await api("progress", undefined, "DELETE"));
    setProgressError("");
  }
  const levels = course?.levels ?? [];
  const count = levels.filter((l) => progress[l.id]).length;
  const next = levels.find(
    (l) => !progress[l.id] && l.prerequisites.every((k) => progress[k]),
  );
  return {
    course,
    levels,
    caps,
    checking,
    backend,
    error,
    progress,
    progressError,
    count,
    next,
    validate,
    reset,
    refresh,
    revision,
  };
}
export type Environment = ReturnType<typeof useEnvironment>;
