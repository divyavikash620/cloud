# Native wire contract v1

One UTF-8 JSON object on stdin through EOF, up to 32 KiB, nesting at most eight. See [constant](../scenarios/unequal.json) and [explicit](../scenarios/burst.json). Required fields only. Use unique keys.

- version is integer 1, policy is roundRobin or weighted.
- servers is an ordered array of 1–6 objects. id matches [A-Za-z0-9_-]{1,24} and is unique. serviceMs is 1–60000, capacity 0–500, weight 1–100.
- Provide either arrivals (0–500 nondecreasing times 0–30000000) or traffic (count 0–500 and intervalMs 0–60000, starting at zero). All numeric inputs are integers.

Success exits 0. Stdout is one JSON object with version 1, engineVersion "0.1.0", events and metrics. Each event contains seq, timeMs, type, request (one-based arrival index), server (ID or null before routing) and payload with arrivalMs and queueDepth (after transition, null before routing). Types are REQUEST_ARRIVED, REQUEST_ROUTED, REQUEST_QUEUED, REQUEST_REJECTED, SERVICE_STARTED and SERVICE_COMPLETED.

Metrics contain arrived, completed, rejected, queued, processing, maxQueue, durationMs, throughputRps, avgLatencyMs, p95Ms and servers in configuration order. Server fields are id, assigned, completed, rejected, busyMs, maxQueue and utilization. See [metric definitions](../docs/SIMULATION_MODEL.md).

Exit 2 indicates INVALID_SCENARIO and 3 indicates ENGINE_FAILURE. Stdout carries version, error and message. Diagnostics go to stderr. Limits are 2500 events, 512 KiB plus newline, 3 seconds for the event loop and 5 seconds for the API child process.
