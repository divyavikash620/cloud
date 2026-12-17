# Native wire contracts

One UTF-8 JSON object on stdin through EOF, up to 32 KiB, nesting at most eight. Use unique keys and only the specified fields. Numbers used as inputs are integers. The HTTP API remains under /api/v1.

## Common scenario fields

- version is 1 or 2. Both accept policy roundRobin or weighted. Version 2 also accepts leastOutstanding.
- servers is an ordered array of 1–6 objects. Each has a unique id matching [A-Za-z0-9_-]{1,24}, serviceMs 1–60000, capacity 0–500 and weight 1–100.
- Exactly one of arrivals (0–500 nondecreasing times 0–30000000) or traffic (count 0–500 and intervalMs 0–60000, starting at zero). See [constant](../scenarios/unequal.json) and [explicit](../scenarios/burst.json).

## Required additional fields for version 2

See [delayed recovery](../scenarios/incident.json) and [queue loss](../scenarios/crash.json).

| Field | Type and constraints |
| --- | --- |
| observationEndMs | 1–30000000, inclusive of every arrival and fault |
| faults | 0–24 objects with nondecreasing timeMs starting at or after zero, configured serverId and action down or up. Per server, strictly increasing times, alternating actions beginning with down. |
| healthChecks | Object with boolean enabled, intervalMs 1–60000, failureThreshold and recoveryThreshold each 1–5. When enabled, floor(observationEndMs / intervalMs) ≤ 200. |

## Results

Success exits 0 with version equal to the input schema, engineVersion "0.3.0", events and metrics. History additionally accepts "0.1.0" and "0.2.0" for schema 1 only. Record envelopes remain at storage version 1. No migration occurs on read.

Every event has contiguous zero-based seq, virtual timeMs, type, request, server and payload. Request events have a one-based request ID. Server is the configured ID except on arrival and unassigned failure, where it is null. Request payloads include original arrivalMs and post-event queueDepth (null without a server). Both versions emit REQUEST_ARRIVED, REQUEST_ROUTED, REQUEST_QUEUED, REQUEST_REJECTED, SERVICE_STARTED and SERVICE_COMPLETED.

| Additional v2 event | Payload fields and meaning |
| --- | --- |
| SERVER_DOWN / SERVER_UP | Boolean up after the change, boolean eligible unchanged. Losses follow individually. |
| HEALTH_PROBE | Boolean up sampled, eligible **before** any transition, integer successes and failures after updating the consecutive streaks |
| HEALTH_CHANGED | Boolean previous and new boolean eligible |
| REQUEST_FAILED | Request payload plus reason equal to NO_HEALTHY_SERVER, SERVER_UNAVAILABLE, IN_FLIGHT_INTERRUPTED or QUEUE_LOST |

Infrastructure events have request null and a configured server ID. Exclusion and re-admission are explicit. An interrupted request is still visible between SERVER_DOWN and its loss event. Prefix index k includes precisely the first k events.

Metrics contain arrived, completed, rejected, queued, processing, maxQueue, durationMs, throughputRps, avgLatencyMs, p95Ms and servers in configuration order. Server fields are id, assigned, completed, rejected, busyMs, maxQueue and utilization. Version 2 adds global failed, successRate and failureReasons (all four keys with counts), plus failed per server. See [definitions](../docs/SIMULATION_MODEL.md).

Exit 2 indicates INVALID_SCENARIO and 3 indicates ENGINE_FAILURE. The error envelope carries version 1, error and message. Diagnostics go to stderr. Limits are 2500 events and 512 KiB for v1, 5000 events and 1.5 MiB for v2, plus one final newline. See [bounds](../docs/ENGINE.md). Excess output fails the run.
