export interface Server {
  id: string;
  serviceMs: number;
  capacity: number;
  weight: number;
}
export type Policy = "roundRobin" | "weighted";
export interface Scenario {
  version: 1;
  policy: Policy;
  servers: Server[];
  traffic?: { count: number; intervalMs: number };
  arrivals?: number[];
}
export interface Step {
  seq: number;
  timeMs: number;
  type: string;
  request: number;
  server: string | null;
  payload: { queueDepth: number | null; arrivalMs: number };
}
export interface Metrics {
  arrived: number;
  completed: number;
  rejected: number;
  throughputRps: number | null;
  avgLatencyMs: number | null;
  p95Ms: number | null;
  maxQueue: number;
  servers: {
    id: string;
    assigned: number;
    completed: number;
    rejected: number;
    utilization: number | null;
    maxQueue: number;
  }[];
}
export interface Run {
  id: string;
  scenario: Scenario;
  result: { metrics: Metrics; events: Step[] };
}
export interface Capabilities {
  engineError: string;
  dockerError?: string;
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
}
export const policies = { roundRobin: "Round robin", weighted: "Weighted RR" };
export interface RequestState {
  id: number;
  arrival: number;
  state: string;
  server: string | null;
  start?: number;
  completed?: number;
  last: number;
}
export function traceAt(s: Scenario, events: Step[], index: number) {
  const waiting = new Map(s.servers.map((n) => [n.id, [] as number[]]));
  const requests: RequestState[] = [];
  const nodes = s.servers.map((server) => ({
    ...server,
    queue: 0,
    active: 0,
    assigned: 0,
    completed: 0,
    rejected: 0,
  }));
  let arrived = 0;
  const end = Math.max(0, Math.min(events.length, Math.floor(index)));
  for (const e of events.slice(0, end)) {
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
    const node = nodes.find((n) => n.id === e.server);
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
