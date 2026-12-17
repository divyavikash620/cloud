import { SlidersHorizontal, Plus, Trash2 } from "lucide-react";
import { type Scenario, type Policy, policies } from "./model";
export function Editor({
  s,
  edit,
  i,
  select,
  allowed,
}: {
  s: Scenario;
  edit: (v: Scenario) => void;
  i: number;
  select: (i: number) => void;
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
    return (
      <label>
        {label}
        <input
          required
          type="number"
          min={min}
          max={max}
          disabled={disabled}
          value={Number.isNaN(value) ? "" : value}
          onChange={(e) => set(e.target.valueAsNumber)}
        />
      </label>
    );
  }
  return (
    <section className="editor">
      <div className="bar">
        <h2>
          <SlidersHorizontal />
          Configuration
        </h2>
        <small className="push">Draft</small>
      </div>
      <fieldset disabled={locked("policy")}>
        <h3>Routing policy</h3>
        <div className="tabs">
          {(Object.keys(policies) as Policy[]).map((k) => (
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
      </fieldset>
      <fieldset disabled={locked("traffic")}>
        <h3>Workload</h3>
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
              defaultValue={s.arrivals?.join(", ")}
              onChange={(e) =>
                edit({
                  ...s,
                  arrivals: e.target.value.trim()
                    ? e.target.value
                        .split(",")
                        .map((x) => (x.trim() ? Number(x) : NaN))
                    : [],
                })
              }
            />
          </label>
        )}
      </fieldset>
      <fieldset>
        <h3>
          Servers · {s.servers.length}
          <button
            type="button"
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
        <div className="tabs wrap">
          {s.servers.map((n, j) => (
            <button
              key={n.id}
              type="button"
              aria-pressed={i === j}
              onClick={() => select(j)}
            >
              {n.id}
            </button>
          ))}
        </div>
        {(["serviceMs", "capacity", "weight"] as const).map((k, j) => (
          <div key={k}>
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
        <small>
          Weights apply to weighted RR only. Capacity excludes the active
          worker.
        </small>
        <button
          type="button"
          className="remove"
          disabled={locked("count") || s.servers.length === 1}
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
