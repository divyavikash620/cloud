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
  payload: { queueDepth: number };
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
): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Forge-Token": token },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(data.message || data.error || response.statusText);
  if (path === "health") token = data.token;
  return data;
}
export const policies = { roundRobin: "Round robin", weighted: "Weighted RR" };
export function replay(s: Scenario, events: Step[], index: number) {
  const nodes = s.servers.map((server) => ({
    ...server,
    queue: 0,
    active: 0,
    assigned: 0,
    completed: 0,
    rejected: 0,
  }));
  let arrived = 0;
  for (const e of events.slice(0, index)) {
    if (e.type === "REQUEST_ARRIVED") arrived++;
    const node = nodes.find((n) => n.id === e.server);
    if (!node) continue;
    node.queue = e.payload.queueDepth;
    switch (e.type) {
      case "REQUEST_ROUTED":
        node.assigned++;
        break;
      case "SERVICE_STARTED":
        node.active = e.request;
        break;
      case "SERVICE_COMPLETED":
        node.active = 0;
        node.completed++;
        break;
      case "REQUEST_REJECTED":
        node.rejected++;
    }
  }
  return { nodes, arrived };
}
