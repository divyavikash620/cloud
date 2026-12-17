import { useEffect, useState } from "react";
import { api, message } from "../model";
import type { Environment } from "../app/environment";
type Phase = {
  a: number;
  b: number;
  transportErrors: number;
  httpErrors: number;
  other: number;
  latest: Session["samples"];
};
export type Session = {
  evidence: {
    baseline: Phase;
    degraded: Phase;
    recovery: Phase;
    stopAt: number;
    restartAt: number;
    repeat: boolean;
  };
  id: string;
  lab: string;
  state: string;
  operation?: string;
  checkedAt: number;
  containers: string;
  error: string;
  stopped: boolean;
  sawA: boolean;
  sawB: boolean;
  failedOver: boolean;
  recovered: boolean;
  samples: { body: string; status: number; ms: number }[];
};

export function useLab(env: Environment) {
  const problem = env.caps?.dockerError;
  const [pending, operation] = useState("");
  const [session, set] = useState<Session | null>();
  const [error, report] = useState("");
  const [count, amount] = useState(6);
  const [busy, wait] = useState(false);
  const checking =
    env.checking || (!session && session !== null && !error && !!env.caps);
  const working =
    !!session && ["STARTING", "WORKING", "REMOVING"].includes(session.state);
  const ready =
    !!session &&
    !!env.caps &&
    !problem &&
    !checking &&
    ["READY", "DEGRADED"].includes(session.state);
  function recheck() {
    if (!busy) {
      report("");
      set(undefined);
      env.refresh();
    }
  }
  useEffect(() => {
    if (!env.revision || busy) return;
    let active = true;
    api<{ session: Session | null }>("labs")
      .then((data) => {
        if (active) {
          set(data.session?.state === "REMOVED" ? null : data.session);
          report("");
        }
      })
      .catch((e) => {
        if (active) {
          set(undefined);
          report(message(e));
        }
      });
    return () => {
      active = false;
    };
  }, [env.revision]);
  useEffect(() => {
    if (!session || (!working && !ready) || busy || checking || problem) return;
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const next = await api<Session>("lab-sessions/" + session.id);
          if (active) set(next);
        } catch (e) {
          if (active) {
            set(undefined);
            report(
              message(e) +
                " Session status is unknown. Recheck before sending another action.",
            );
          }
        }
      },
      working ? 750 : 4000,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [session, working, ready, busy, checking, problem]);
  // Background tabs can throttle timers. Discard an old observation on return.
  useEffect(() => {
    if (!ready || busy) return;
    function visible() {
      if (!document.hidden) recheck();
    }
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [ready, busy]);
  async function action(name: string, lab?: string) {
    if (busy || working || checking) return;
    operation(name);
    wait(true);
    report("");
    try {
      const path = "lab-sessions/" + session?.id;

      set(
        await (lab
          ? api<Session>("labs/" + lab + "/start", {})
          : name === "remove"
            ? api<Session>(path, undefined, "DELETE")
            : api<Session>(path + "/actions", {
                action: name,
                count: name === "send" ? count : 0,
              })),
      );
    } catch (e) {
      set(undefined);
      report(message(e) + " Refresh the session before retrying.");
    } finally {
      wait(false);
      operation("");
    }
  }
  const s = session?.state === "REMOVED" ? null : session;
  const state =
    (problem || checking) && (s?.state === "READY" || s?.state === "DEGRADED")
      ? "UNKNOWN"
      : s?.state;
  const unavailable = !env.caps || !!problem || busy || !!working || checking;

  return {
    s,
    state: !env.caps && s ? "UNKNOWN" : state,
    removed: session?.state === "REMOVED",
    session,
    working,
    ready,
    problem,
    error,
    checking,
    busy,
    pending,
    count,
    amount,
    action,
    recheck,
    unavailable,
  };
}
export type LabState = ReturnType<typeof useLab>;
