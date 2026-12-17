export interface Server {
  id: string;
  serviceMs: number;
  capacity: number;
  weight: number;
}
export type Policy = "roundRobin" | "weighted" | "leastOutstanding";
export interface Fault {
  timeMs: number;
  serverId: string;
  action: "down" | "up";
}
export interface Checks {
  enabled: boolean;
  intervalMs: number;
  failureThreshold: number;
  recoveryThreshold: number;
}
interface Workload {
  servers: Server[];
  traffic?: { count: number; intervalMs: number };
  arrivals?: number[];
}
export type IncidentScenario = Workload & {
  version: 2;
  policy: Policy;
  faults: Fault[];
  healthChecks: Checks;
  observationEndMs: number;
};
export type Scenario =
  | IncidentScenario
  | (Workload & { version: 1; policy: Exclude<Policy, "leastOutstanding"> });
export type Reason =
  | "IN_FLIGHT_INTERRUPTED"
  | "QUEUE_LOST"
  | "SERVER_UNAVAILABLE"
  | "NO_HEALTHY_SERVER";
export const causes: Record<Reason, string> = {
  IN_FLIGHT_INTERRUPTED: "Service interrupted",
  QUEUE_LOST: "Queue lost",
  SERVER_UNAVAILABLE: "Target unavailable",
  NO_HEALTHY_SERVER: "No eligible server",
};
type BaseStep = { seq: number; timeMs: number };
type Detail = { arrivalMs: number; queueDepth: number | null };
type Physical = { up: boolean; eligible: boolean };
export type RequestStep = BaseStep & {
  request: number;
  server: string | null;
  type:
    | "REQUEST_ARRIVED"
    | "REQUEST_ROUTED"
    | "REQUEST_QUEUED"
    | "REQUEST_REJECTED"
    | "SERVICE_STARTED"
    | "SERVICE_COMPLETED";
  payload: Detail;
};
export type Infrastructure = BaseStep & { request: null; server: string } & (
    | { type: "SERVER_DOWN" | "SERVER_UP"; payload: Physical }
    | {
        type: "HEALTH_PROBE";
        payload: Physical & { successes: number; failures: number };
      }
    | {
        type: "HEALTH_CHANGED";
        payload: { previous: boolean; eligible: boolean };
      }
  );
export type LostStep = BaseStep & {
  type: "REQUEST_FAILED";
  request: number;
  server: string | null;
  payload: Detail & { reason: Reason };
};
export type Step = RequestStep | Infrastructure | LostStep;
export interface Metrics {
  arrived: number;
  failed?: number;
  failureReasons?: Record<Reason, number>;
  successRate?: number | null;
  durationMs: number;
  completed: number;
  rejected: number;
  throughputRps: number | null;
  avgLatencyMs: number | null;
  p95Ms: number | null;
  maxQueue: number;
  servers: {
    id: string;
    assigned: number;
    failed?: number;
    busyMs: number;
    completed: number;
    rejected: number;
    utilization: number | null;
    maxQueue: number;
  }[];
}
export interface Run {
  id: string;
  scenario: Scenario;
  result: {
    version: 1 | 2;
    engineVersion: string;
    metrics: Metrics;
    events: Step[];
  };
}
export interface Capabilities {
  engineError: string;
  dockerError?: string;
  engineVersion?: string;
  backendVersion?: string;
  javaVersion?: number;
}
let token = "";
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  onHeaders?: (headers: Headers) => void,
): Promise<T> {
  let response: Response, data;
  try {
    response = await fetch("/api/v1/" + path, {
      method,
      headers: { "Content-Type": "application/json", "X-Forge-Token": token },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(16000),
    });
    data = await response.json();
  } catch (e) {
    if (e instanceof TypeError)
      window.dispatchEvent(new Event("forge-offline"));
    if (e instanceof SyntaxError)
      throw Error(
        "The local API returned unreadable data. Check the Spring Boot log and reload.",
      );
    const reason =
      e instanceof DOMException && e.name === "TimeoutError"
        ? "Local request timed out."
        : "Cannot reach CloudForge.";
    throw Error(
      reason + " Check the local server and refresh before retrying.",
    );
  }
  if (!response.ok)
    throw Error(
      data?.message ||
        data?.error ||
        "Request failed (HTTP " + response.status + ")",
    );
  if (path === "health") token = data.token;
  onHeaders?.(response.headers);
  return data;
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export function draftError(s: Scenario) {
  const integer = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max;
  if (
    s.traffic &&
    (!integer(s.traffic.count, 0, 500) ||
      !integer(s.traffic.intervalMs, 0, 60000))
  )
    return "Use 0–500 requests and a whole interval from 0 to 60000 ms.";
  for (const node of s.servers) {
    if (!integer(node.serviceMs, 1, 60000))
      return node.id + " needs an integer service time of 1–60000 ms.";
    if (!integer(node.capacity, 0, 500))
      return node.id + " needs an integer queue capacity of 0–500.";
    if (!integer(node.weight, 1, 100))
      return node.id + " needs an integer routing weight of 1–100.";
  }
  if (s.arrivals) {
    if (s.arrivals.length > 500) return "Enter at most 500 arrival times.";
    const invalid = s.arrivals.findIndex(
      (n, i, a) => !integer(n, i ? a[i - 1] : 0, 30000000),
    );
    if (invalid !== -1)
      return (
        "Check arrival " +
        (invalid + 1) +
        ". Enter ordered whole milliseconds from 0 to 30000000, separated by commas."
      );
  }
  if (s.version === 2) {
    const end = s.observationEndMs,
      h = s.healthChecks;
    const last = s.traffic
      ? (s.traffic.count - 1) * s.traffic.intervalMs
      : (s.arrivals?.at(-1) ?? 0);
    if (!integer(end, 1, 30000000) || last > end)
      return "Observation end must include every arrival and be within 1–30000000 ms.";
    if (
      !integer(h.intervalMs, 1, 60000) ||
      !integer(h.failureThreshold, 1, 5) ||
      !integer(h.recoveryThreshold, 1, 5)
    )
      return "Use a probe interval of 1–60000 ms and thresholds of 1–5.";
    if (h.enabled && Math.floor(end / h.intervalMs) > 200)
      return (
        "Maximum 200 probe rounds. Increase the interval to at least " +
        (Math.floor(end / 201) + 1) +
        " ms."
      );
    return faultError(s);
  }
}
export function faultError(s: IncidentScenario) {
  const last = new Map<string, Fault>();
  if (s.faults.length > 24) return "Use at most 24 changes.";
  for (const [i, f] of s.faults.entries()) {
    const prefix = "Change " + (i + 1) + " · ",
      prior = last.get(f.serverId);
    if (!s.servers.some((n) => n.id === f.serverId))
      return prefix + "Restore " + f.serverId + " or change its schedule.";
    if (
      !Number.isInteger(f.timeMs) ||
      f.timeMs < (s.faults[i - 1]?.timeMs ?? 0) ||
      f.timeMs > s.observationEndMs
    )
      return prefix + "Enter an ordered whole time within observation.";
    if (prior?.timeMs === f.timeMs)
      return prefix + "Use distinct times for " + f.serverId + ".";
    if (f.action === (prior?.action ?? "up"))
      return (
        prefix +
        f.serverId +
        " is already " +
        f.action +
        ". Alternate down and recovery."
      );
    last.set(f.serverId, f);
  }
}
export const policies = {
  roundRobin: "Round robin",
  weighted: "Weighted RR",
  leastOutstanding: "Least outstanding requests",
};
export interface RequestState {
  id: number;
  arrival: number;
  state: string;
  server: string | null;
  start?: number;
  completed?: number;
  ended?: number;
  reason?: Reason;
  last: number;
}
export function traceAt(s: Scenario, events: Step[], index: number) {
  const waiting = new Map(s.servers.map((n) => [n.id, [] as number[]]));
  const requests: RequestState[] = [];
  const nodes = s.servers.map((server) => ({
    ...server,
    queue: 0,
    active: 0,
    up: true,
    eligible: true,
    hits: 0,
    misses: 0,
    failed: 0,
    assigned: 0,
    completed: 0,
    rejected: 0,
  }));
  let arrived = 0;
  const end = Math.max(0, Math.min(events.length, Math.floor(index)));
  for (let i = 0; i < end; i++) {
    const e = events[i];
    const node = nodes.find((n) => n.id === e.server);
    if (e.request === null) {
      if (!node) continue;
      if (e.type === "HEALTH_CHANGED") node.eligible = e.payload.eligible;
      else if (e.type === "HEALTH_PROBE") {
        node.hits = e.payload.successes;
        node.misses = e.payload.failures;
      } else node.up = e.payload.up;
      continue;
    }
    if (e.type === "REQUEST_ARRIVED") {
      arrived++;
      requests.push({
        id: e.request,
        arrival: e.timeMs,
        state: "Arrived",
        server: null,
        last: e.seq,
      });
    }
    const r = requests[e.request - 1];
    r.last = e.seq;
    if (e.type === "REQUEST_FAILED") {
      r.state = "Failed";
      r.reason = e.payload.reason;
      r.ended = e.timeMs;
      if (node) {
        node.failed++;
        const line = waiting.get(node.id)!;
        if (node.active === r.id) node.active = 0;
        else if (line[0] === r.id) line.shift();
        node.queue = line.length;
      }
      continue;
    }
    if (!node) continue;
    node.queue = e.payload.queueDepth ?? 0;
    const queue = waiting.get(node.id)!;
    switch (e.type) {
      case "REQUEST_ROUTED":
        r.server = node.id;
        r.state = "Routed";
        node.assigned++;
        break;
      case "REQUEST_QUEUED":
        queue.push(e.request);
        r.state = "Queued";
        break;
      case "SERVICE_STARTED":
        if (queue[0] === e.request) queue.shift();
        r.start = e.timeMs;
        r.state = "Processing";
        node.active = e.request;
        break;
      case "SERVICE_COMPLETED":
        r.completed = e.timeMs;
        r.state = "Completed";
        node.active = 0;
        node.completed++;
        break;
      case "REQUEST_REJECTED":
        r.state = "Rejected";
        r.ended = e.timeMs;
        node.rejected++;
    }
  }
  return { nodes, arrived, waiting, requests };
}
export type Snapshot = ReturnType<typeof traceAt>;
export function replay(s: Scenario, events: Step[], index: number) {
  const { nodes, arrived } = traceAt(s, events, index);
  return { nodes, arrived };
}
