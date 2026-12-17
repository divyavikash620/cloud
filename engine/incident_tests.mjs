// Independent, deliberately slow tick model against the actual CLI.
// Each worker owns one ordered line, including the request at the counter.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
const input = (name) =>
  JSON.parse(
    readFileSync(new URL("../scenarios/" + name + ".json", import.meta.url)),
  );
function execute(s, invalid = false) {
  const p = spawnSync(process.argv[2], [], {
    input: JSON.stringify(s),
    encoding: "utf8",
    maxBuffer: 1572865,
  });
  assert.equal(p.status, invalid ? 2 : 0, p.stderr + JSON.stringify(s));
  const data = JSON.parse(p.stdout);
  if (invalid) assert.equal(data.error, "INVALID_SCENARIO");
  return data;
}
function check(s) {
  const { events, metrics: m, engineVersion, version } = execute(s);
  assert.equal(version, 2);
  assert.equal(engineVersion, "0.3.0");
  const workers = s.servers.map((n) => ({
    ...n,
    line: [],
    up: true,
    eligible: true,
    probes: [],
    assigned: 0,
    rejected: 0,
    completed: 0,
    failed: 0,
    busyMs: 0,
    maxQueue: 0,
    turns: 0,
  }));
  let seq = 0,
    t = 0,
    cursor = 0,
    turn = 0,
    id = 0;
  const reasons = {
      NO_HEALTHY_SERVER: 0,
      SERVER_UNAVAILABLE: 0,
      IN_FLIGHT_INTERRUPTED: 0,
      QUEUE_LOST: 0,
    },
    latency = [];
  function expect(type, n, r, payload) {
    const expected = {
      type,
      seq,
      timeMs: t,
      request: r ?? null,
      server: n?.id ?? null,
      payload: r
        ? {
            arrivalMs: s.arrivals[r - 1],
            queueDepth: n ? Math.max(0, n.line.length - 1) : null,
            ...payload,
          }
        : payload,
    };
    assert.deepEqual(
      events[seq++],
      expected,
      "At event " +
        (seq - 1) +
        " expected " +
        JSON.stringify(expected) +
        " got " +
        JSON.stringify(events[seq - 1]),
    );
  }
  function start(n) {
    n.start = t;
    n.order = seq;
    expect("SERVICE_STARTED", n, n.line[0]);
  }
  function fail(n, r, reason) {
    reasons[reason]++;
    if (n) n.failed++;
    expect("REQUEST_FAILED", n, r, { reason });
  }
  const h = s.healthChecks;
  for (; t <= s.observationEndMs || workers.some((n) => n.line.length); ++t) {
    for (const w of workers) if (w.line.length) w.busyMs++;
    for (const n of workers
      .filter((w) => w.line.length && t - w.start === w.serviceMs)
      .sort((a, b) => a.order - b.order)) {
      const r = n.line[0];
      expect("SERVICE_COMPLETED", n, r);
      n.completed++;
      latency.push(t - s.arrivals[r - 1]);
      n.line.shift();
      if (n.line.length) start(n);
    }
    for (const f of s.faults.filter((f) => f.timeMs === t)) {
      const n = workers.find((n) => n.id === f.serverId);
      n.up = f.action === "up";
      expect(n.up ? "SERVER_UP" : "SERVER_DOWN", n, null, {
        up: n.up,
        eligible: n.eligible,
      });
      if (!n.up && n.line.length) {
        fail(n, n.line[0], "IN_FLIGHT_INTERRUPTED");
        while (n.line.length > 1) fail(n, n.line.splice(1, 1)[0], "QUEUE_LOST");
        n.line = [];
      }
    }
    if (h.enabled && t > 0 && t <= s.observationEndMs && t % h.intervalMs === 0)
      for (const n of workers) {
        n.probes.unshift(n.up);
        const streak = (value) =>
          n.probes
            .slice(0, value ? h.recoveryThreshold : h.failureThreshold)
            .findIndex((x) => x !== value);
        const length = (value) =>
          streak(value) < 0
            ? Math.min(
                n.probes.length,
                value ? h.recoveryThreshold : h.failureThreshold,
              )
            : streak(value);
        const successes = length(true),
          failures = length(false);
        expect("HEALTH_PROBE", n, null, {
          up: n.up,
          eligible: n.eligible,
          successes,
          failures,
        });
        if (
          (n.eligible && failures >= h.failureThreshold) ||
          (!n.eligible && successes >= h.recoveryThreshold)
        ) {
          n.eligible = !n.eligible;
          expect("HEALTH_CHANGED", n, null, {
            previous: !n.eligible,
            eligible: n.eligible,
          });
          turn = 0;
          for (const w of workers) w.turns = 0;
        }
      }
    while (s.arrivals[id] === t) {
      expect("REQUEST_ARRIVED", null, ++id);
      const pool = workers.filter((n) => n.eligible);
      if (!pool.length) {
        fail(null, id, "NO_HEALTHY_SERVER");
        continue;
      }
      const total = pool.reduce((sum, n) => sum + n.weight, 0);
      ++turn;
      const rank = (n) =>
        s.policy === "leastOutstanding"
          ? n.line.length
          : s.policy === "weighted"
            ? total * n.turns - turn * n.weight
            : (workers.indexOf(n) + workers.length - cursor) % workers.length;
      const n = pool.sort((a, b) => rank(a) - rank(b))[0];
      n.assigned++;
      n.turns++;
      cursor = (workers.indexOf(n) + 1) % workers.length;
      expect("REQUEST_ROUTED", n, id);
      if (!n.up) fail(n, id, "SERVER_UNAVAILABLE");
      else if (n.line.length > n.capacity) {
        n.rejected++;
        expect("REQUEST_REJECTED", n, id);
      } else {
        n.line.push(id);
        n.maxQueue = Math.max(n.maxQueue, n.line.length - 1);
        if (n.line.length === 1) start(n);
        else expect("REQUEST_QUEUED", n, id);
      }
    }
  }
  assert.equal(seq, events.length);
  const end = t - 1,
    completed = latency.length;
  latency.sort((a, b) => a - b);
  assert.deepEqual(m, {
    arrived: id,
    completed,
    failed: Object.values(reasons).reduce((x, y) => x + y),
    failureReasons: reasons,
    rejected: workers.reduce((sum, n) => sum + n.rejected, 0),
    queued: 0,
    processing: 0,
    maxQueue: Math.max(...workers.map((n) => n.maxQueue)),
    durationMs: end,
    throughputRps: (completed * 1000) / end,
    successRate: id ? completed / id : null,
    avgLatencyMs: completed
      ? latency.reduce((x, y) => x + y) / completed
      : null,
    p95Ms: latency[Math.ceil(completed * 0.95) - 1] ?? null,
    servers: workers.map(
      ({ id, assigned, completed, rejected, failed, maxQueue, busyMs }) => ({
        id,
        assigned,
        completed,
        rejected,
        failed,
        maxQueue,
        busyMs,
        utilization: busyMs / end,
      }),
    ),
  });
  return m;
}
const a = input("crash"),
  b = input("incident");
const m = check(a);
assert.deepEqual(
  [
    m.arrived,
    m.completed,
    m.rejected,
    m.failed,
    m.queued,
    m.processing,
    m.maxQueue,
    m.durationMs,
    m.avgLatencyMs,
    m.p95Ms,
    m.throughputRps,
  ],
  [9, 3, 1, 5, 0, 0, 1, 50, 15, 20, 60],
);
assert.ok(Math.abs(m.successRate - 3 / 9) < 1e-10);
assert.deepEqual(m.failureReasons, {
  IN_FLIGHT_INTERRUPTED: 1,
  QUEUE_LOST: 1,
  SERVER_UNAVAILABLE: 1,
  NO_HEALTHY_SERVER: 2,
});
assert.deepEqual(m.servers[0], {
  id: "A",
  assigned: 7,
  completed: 3,
  rejected: 1,
  failed: 3,
  busyMs: 35,
  maxQueue: 1,
  utilization: 0.7,
});
const down = (timeMs, serverId = "A", action = "down") => ({
  timeMs,
  serverId,
  action,
});
const up = (t, n) => down(t, n, "up");
const off = { ...a.healthChecks, enabled: false };
check({ ...a, faults: [], arrivals: [], healthChecks: off });
check({ ...a, faults: [], healthChecks: off });
check({ ...a, arrivals: [], faults: [down(0)] });
check({
  ...a,
  faults: [down(3), up(4)],
  arrivals: [0, 4, 10],
  healthChecks: off,
});
check({ ...a, faults: [down(10)], arrivals: [0, 0, 10] });
check({
  ...a,
  faults: [down(3), up(4), down(8), up(12), down(21), up(31)],
  healthChecks: {
    ...a.healthChecks,
    failureThreshold: 2,
    recoveryThreshold: 2,
  },
});
for (const policy of ["weighted", "roundRobin", "leastOutstanding"]) {
  const s = {
    ...b,
    policy,
    faults: [down(20, "B"), down(20), up(40), up(60, "B"), down(80), up(120)],
    arrivals: [0, 0, 0, 0, 20, 40, 60, 70, 80, 100, 120, 160, 200],
  };
  s.servers = structuredClone(s.servers);
  s.servers[1].weight = 3;
  check(s);
  assert.deepEqual(execute(s), execute(s));
}
const seed = 0x1c1de;
let state = seed;
function random(n) {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return (state >>> 8) % n;
}
for (let trial = 0; trial < 120; trial++) {
  const servers = Array.from({ length: 1 + random(6) }, (_, i) => ({
    id: "n" + i,
    serviceMs: 1 + random(15),
    capacity: random(5),
    weight: 1 + random(10),
  }));
  const faults = [],
    offline = new Set();
  for (let time = 0; time <= 50 && faults.length < 24; time++)
    if (random(4) === 0) {
      const id = servers[random(servers.length)].id;
      if (offline.delete(id)) faults.push(up(time, id));
      else {
        offline.add(id);
        faults.push(down(time, id));
      }
    }
  const s = {
    version: 2,
    policy: ["weighted", "leastOutstanding", "roundRobin"][trial % 3],
    servers,
    arrivals: Array.from({ length: random(55) }, () => random(51)).sort(
      (x, y) => x - y,
    ),
    faults,
    observationEndMs: 50,
    healthChecks: {
      enabled: !!(trial % 4),
      intervalMs: 1 + random(6),
      failureThreshold: 1 + random(5),
      recoveryThreshold: 1 + random(5),
    },
  };
  try {
    check(s);
  } catch (error) {
    console.error({ seed, trial }, JSON.stringify(s));
    throw error;
  }
}
for (const bad of [
  { version: 3 },
  { unknown: true },
  { traffic: { count: 1, intervalMs: 1 } },
  { observationEndMs: 25 },
  { observationEndMs: 30000001 },
  { observationEndMs: 2000 + 10 },
  { faults: [up(1)] },
  { faults: [down(-1)] },
  { faults: [down(4), down(5)] },
  { faults: [down(4), up(4)] },
  { faults: [down(4), up(3)] },
  { faults: [down(41)] },
  { faults: [down(3, "Z")] },
  { faults: Array.from({ length: 25 }, (_, i) => (i % 2 ? up(i) : down(i))) },
  { faults: [{ ...down(3), extra: 0 }] },
  ...[
    { intervalMs: 0 },
    { failureThreshold: 6 },
    { recoveryThreshold: 0 },
    { enabled: 1 },
    { foo: 0 },
  ].map((v) => ({ healthChecks: { ...a.healthChecks, ...v } })),
])
  execute({ ...a, ...bad }, true);
const max = {
  ...a,
  servers: Array.from({ length: 6 }, (_, i) => ({
    ...a.servers[0],
    id: "x".repeat(23) + i,
    capacity: 500,
  })),
  arrivals: Array(500).fill(12000000),
  observationEndMs: 12000000,
  healthChecks: { ...a.healthChecks, intervalMs: 60000 },
  faults: Array.from({ length: 24 }, (_, i) =>
    down((i + 1) * 60000, "x".repeat(23), i % 2 ? "up" : "down"),
  ),
};
for (const f of max.faults) f.serverId += "0";
const full = execute(max);
assert.equal(full.events.length, 2494 + 1200 + 24 + 24);
assert.ok(JSON.stringify(full).length < 1572864);
console.log(
  "120 randomized tick trials, fixed timelines and bounds passed. Large trace",
  full.events.length,
  JSON.stringify(full).length,
  "bytes",
);
