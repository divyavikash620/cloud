import {
  causes,
  type Step,
  type Infrastructure,
  type LostStep,
} from "../model";
export interface Incident {
  server: string;
  down: Infrastructure;
  up?: Infrastructure;
  excluded?: Infrastructure;
  readmitted?: Infrastructure;
  alreadyExcluded: boolean;
  lost: LostStep[];
}
// Each physical DOWN opens a new window. Never match a late transition across a second crash.
export function incidents(events: Step[]) {
  const all: Incident[] = [],
    current = new Map<string, Incident>();
  for (const e of events) {
    if (!e.server) continue;
    const w = current.get(e.server);
    if (e.type === "SERVER_DOWN") {
      const next = {
        server: e.server,
        down: e,
        alreadyExcluded: !e.payload.eligible,
        lost: [],
      };
      current.set(e.server, next);
      all.push(next);
    } else if (w) {
      if (e.type === "SERVER_UP") w.up = e;
      if (e.type === "HEALTH_CHANGED") {
        if (!w.up && !e.payload.eligible) w.excluded = e;
        if (w.up && e.payload.eligible) w.readmitted = e;
      }
      if (e.type === "REQUEST_FAILED" && !w.up) w.lost.push(e);
    }
  }
  return all;
}
export function delay(w: Incident, recovery = false) {
  const event = recovery ? w.readmitted : w.excluded,
    start = recovery ? w.up : w.down;
  if (!start) return "No physical recovery";
  if (!recovery && w.alreadyExcluded) return "Already excluded";
  if (recovery && w.up?.type === "SERVER_UP" && w.up.payload.eligible)
    return "Remained eligible";
  return event
    ? event.timeMs - start.timeMs + " ms"
    : "Not detected during observation";
}
export function eventName(e: Infrastructure | LostStep) {
  switch (e.type) {
    case "HEALTH_PROBE":
      return e.payload.up ? "Probe passed" : "Probe failed";
    case "SERVER_DOWN":
      return "Server down";
    case "SERVER_UP":
      return "Server up";
    case "HEALTH_CHANGED":
      return e.payload.eligible ? "Re-admitted" : "Excluded";
    case "REQUEST_FAILED":
      return causes[e.payload.reason];
  }
}
export function healthLabel(n: { up: boolean; eligible: boolean }) {
  return (
    (n.up ? "Up" : "Down") + " · " + (n.eligible ? "Eligible" : "Ineligible")
  );
}
