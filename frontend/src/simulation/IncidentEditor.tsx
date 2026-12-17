import { Plus, Trash2, HeartPulse, Clock3 } from "lucide-react";
import {
  faultError,
  type IncidentScenario,
  type Checks,
  type Fault,
} from "../model";
export function IncidentEditor({
  s,
  edit,
  locked,
}: {
  s: IncidentScenario;
  edit: (s: IncidentScenario) => void;
  locked: (k: string) => boolean;
}) {
  const h = s.healthChecks,
    issue = faultError(s);
  function health(p: Partial<Checks>) {
    edit({ ...s, healthChecks: { ...h, ...p } });
  }
  function field(
    label: string,
    v: number,
    max: number,
    set: (n: number) => void,
    disabled: boolean,
    min = 1,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          value={Number.isNaN(v) ? "" : v}
          onChange={(e) => set(e.target.valueAsNumber)}
          min={min}
          max={max}
          disabled={disabled}
          aria-invalid={!Number.isInteger(v) || v < min || v > max}
        />
      </label>
    );
  }
  function fault(i: number, p: Partial<Fault>) {
    edit({
      ...s,
      faults: s.faults.map((f, j) => (i === j ? { ...f, ...p } : f)),
    });
  }
  function append() {
    const previous = s.faults.at(-1);
    edit({
      ...s,
      faults: [
        ...s.faults,
        {
          timeMs: Math.min(s.observationEndMs, (previous?.timeMs ?? -1) + 1),
          serverId: previous?.serverId ?? s.servers[0].id,
          action: previous?.action === "down" ? "up" : "down",
        },
      ],
    });
  }
  return (
    <>
      <fieldset className="checks">
        <h3>
          <HeartPulse />
          Health checks
        </h3>
        <label className="row">
          <input
            type="checkbox"
            checked={h.enabled}
            disabled={locked("enabled")}
            onChange={(e) => health({ enabled: e.target.checked })}
          />
          Periodic probes
        </label>
        {field(
          "Probe interval (ms)",
          h.intervalMs,
          60000,
          (intervalMs) => health({ intervalMs }),
          !h.enabled || locked("intervalMs"),
        )}
        <div className="row">
          {field(
            "Fail after",
            h.failureThreshold,
            5,
            (failureThreshold) => health({ failureThreshold }),
            !h.enabled || locked("failureThreshold"),
          )}
          {field(
            "Recover after",
            h.recoveryThreshold,
            5,
            (recoveryThreshold) => health({ recoveryThreshold }),
            !h.enabled || locked("recoveryThreshold"),
          )}
        </div>
        <small>
          {h.enabled
            ? "Idealized probes count consecutive failures or successes."
            : "Without probes even down servers remain eligible."}
        </small>
      </fieldset>
      <fieldset className="schedule">
        <h3>
          <Clock3 />
          Fault schedule
        </h3>
        {field(
          "Observation end (ms)",
          s.observationEndMs,
          30000000,
          (observationEndMs) => edit({ ...s, observationEndMs }),
          locked("observationEndMs"),
        )}
        {s.faults.length === 0 && <small>No physical changes scheduled.</small>}
        {s.faults.map((f, i) => (
          <div key={i} className="fault">
            <strong>{i + 1}.</strong>
            {locked("faults") ? (
              <span>
                {f.serverId} · {f.action === "up" ? "Recover" : "Down"} at{" "}
                {f.timeMs} ms
              </span>
            ) : (
              <>
                <select
                  aria-label={"Server for change " + (i + 1)}
                  value={f.serverId}
                  onChange={(e) => fault(i, { serverId: e.target.value })}
                >
                  {!s.servers.some((n) => n.id === f.serverId) && (
                    <option disabled>{f.serverId}</option>
                  )}
                  {s.servers.map((n) => (
                    <option key={n.id}>{n.id}</option>
                  ))}
                </select>
                <select
                  aria-label={"Action for change " + (i + 1)}
                  value={f.action}
                  onChange={(e) =>
                    fault(i, { action: e.target.value as Fault["action"] })
                  }
                >
                  <option value="down">Down</option>
                  <option value="up">Recover</option>
                </select>
                <button
                  type="button"
                  title={"Remove change " + (i + 1)}
                  className="icon"
                  onClick={() =>
                    edit({ ...s, faults: s.faults.filter((_, j) => i !== j) })
                  }
                >
                  <Trash2 />
                </button>
                {field(
                  "Time " + (i + 1) + " (ms)",
                  f.timeMs,
                  s.observationEndMs,
                  (timeMs) => fault(i, { timeMs }),
                  false,
                  0,
                )}
              </>
            )}
          </div>
        ))}
        {issue && <small className="danger">{issue}</small>}
        {!locked("faults") && (
          <button
            type="button"
            onClick={append}
            disabled={s.faults.length >= 24}
          >
            <Plus /> Add change
          </button>
        )}
      </fieldset>
    </>
  );
}
