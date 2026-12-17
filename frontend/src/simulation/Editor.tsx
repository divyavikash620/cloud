import { IncidentEditor } from "./IncidentEditor";
import { Plus, Minus, Trash2, Server, GitFork, Radio } from "lucide-react";
import { type Scenario, type Policy, policies } from "../model";
export function Editor({
  s,
  edit,
  i,
  select,
  allowed,

  busy,
  tabs,
}: {
  tabs: React.RefObject<(HTMLButtonElement | null)[]>;
  s: Scenario;
  edit: (v: Scenario) => void;
  i: number;
  select: (i: number) => void;
  busy: boolean;
  allowed?: string[];
}) {
  const node = s.servers[i],
    locked = (key: string) => !!allowed && !allowed.includes(key);
  function number(
    label: string,
    value: number,
    set: (n: number) => void,
    min: number,
    max: number,
    disabled = false,
  ) {
    const id = "setting-" + label.replace(/[^a-z0-9]/gi, "");
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <div className="stepper">
          <button
            type="button"
            title={"Decrease " + label}
            disabled={disabled || value <= min}
            onClick={() =>
              set(Number.isNaN(value) ? min : Math.max(min, value - 1))
            }
          >
            <Minus />
          </button>
          <input
            id={id}
            required
            aria-invalid={
              !Number.isInteger(value) || value < min || value > max
            }
            type="number"
            min={min}
            max={max}
            disabled={disabled}
            value={Number.isNaN(value) ? "" : value}
            onChange={(e) => set(e.target.valueAsNumber)}
          />
          <button
            type="button"
            title={"Increase " + label}
            disabled={disabled || value >= max}
            onClick={() =>
              set(Number.isNaN(value) ? min : Math.min(max, value + 1))
            }
          >
            <Plus />
          </button>
        </div>
      </div>
    );
  }
  return (
    <section className="editor" inert={busy} aria-label="Scenario draft">
      <fieldset disabled={locked("policy")} hidden={locked("policy")}>
        <h3>
          <GitFork />
          Routing policy
        </h3>
        {s.version === 2 ? (
          <select
            aria-label="Routing policy"
            value={s.policy}
            onChange={(e) => edit({ ...s, policy: e.target.value as Policy })}
          >
            {Object.entries(policies).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        ) : (
          <div className="segmented">
            {(["roundRobin", "weighted"] as const).map((k) => (
              <button
                aria-pressed={s.policy === k}
                type="button"
                key={k}
                onClick={() => edit({ ...s, policy: k })}
              >
                {policies[k]}
              </button>
            ))}
          </div>
        )}
      </fieldset>
      {s.version === 2 && <IncidentEditor {...{ s, edit, locked }} />}
      <fieldset disabled={locked("traffic")} hidden={locked("traffic")}>
        <h3>
          <Radio />
          Workload
        </h3>
        <select
          aria-label="Traffic pattern"
          value={s.traffic ? "constant" : "explicit"}
          onChange={() => {
            const { traffic, arrivals, ...base } = s;
            edit(
              traffic
                ? {
                    ...base,
                    arrivals: Array.from(
                      { length: Math.min(500, traffic.count) },
                      (_, i) => i * traffic.intervalMs,
                    ),
                  }
                : {
                    ...base,
                    traffic: { count: arrivals!.length, intervalMs: 32 },
                  },
            );
          }}
        >
          <option value="constant">Constant interval</option>
          <option value="explicit">Explicit arrivals</option>
        </select>
        {s.traffic ? (
          <div className="row">
            {number(
              "Requests",
              s.traffic.count,
              (count) => edit({ ...s, traffic: { ...s.traffic!, count } }),
              0,
              500,
            )}
            {number(
              "Interval (ms)",
              s.traffic.intervalMs,
              (intervalMs) =>
                edit({ ...s, traffic: { ...s.traffic!, intervalMs } }),
              0,
              60000,
            )}
          </div>
        ) : (
          <label>
            Arrival times (ms)
            <textarea
              aria-describedby="arrival-help"
              maxLength={10000}
              defaultValue={s.arrivals?.join(", ")}
              onChange={(e) =>
                edit({
                  ...s,
                  arrivals: e.target.value.trim()
                    ? e.target.value
                        .split(",")
                        .map((x) => (/^\d+$/.test(x.trim()) ? Number(x) : NaN))
                    : [],
                })
              }
            />
            <small id="arrival-help">
              Separate times with commas. Equal times create a burst. Leave
              blank for zero requests.
            </small>
          </label>
        )}
      </fieldset>
      <fieldset className="servers">
        <h3>
          <Server />
          Servers <span className="muted">({s.servers.length})</span>
          <button
            type="button"
            hidden={locked("count")}
            disabled={locked("count") || s.servers.length >= 6}
            onClick={() => {
              let n = 1;
              while (s.servers.some((v) => v.id === "api-0" + n)) n++;
              select(s.servers.length);
              edit({
                ...s,
                servers: [...s.servers, { ...node, id: "api-0" + n }],
              });
            }}
          >
            <Plus /> Add
          </button>
        </h3>
        <div
          className="segmented wrap"
          role="group"
          aria-label="Server settings"
        >
          {s.servers.map((n, j) => (
            <button
              key={n.id}
              ref={(el) => {
                tabs.current[j] = el;
              }}
              type="button"
              aria-pressed={i === j}
              onClick={() => select(j)}
            >
              {n.id}
            </button>
          ))}
        </div>
        {(["serviceMs", "capacity", "weight"] as const).map((k, j) => (
          <div key={k} hidden={locked(k)}>
            {number(
              ["Service time (ms)", "Queue capacity", "Routing weight"][j],
              node[k],
              (x) =>
                edit({
                  ...s,
                  servers: s.servers.map((n, a) =>
                    a === i ? { ...n, [k]: x } : n,
                  ),
                }),
              j === 1 ? 0 : 1,
              [60000, 500, 100][j],
              locked(k),
            )}
          </div>
        ))}
        {allowed && (
          <p className="muted">
            {node.serviceMs} ms service · {node.capacity} waiting slots · weight{" "}
            {node.weight}
          </p>
        )}
        <small>
          Queue capacity excludes the active request. Weights apply only to
          weighted RR.
        </small>
        <button
          type="button"
          className="remove"
          hidden={locked("count")}
          disabled={
            locked("count") || s.servers.length === 1 || (!!allowed && i === 0)
          }
          onClick={() => {
            select(0);
            edit({ ...s, servers: s.servers.filter((_, a) => i !== a) });
          }}
        >
          <Trash2 /> Remove server
        </button>
      </fieldset>
    </section>
  );
}
