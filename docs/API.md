# Local HTTP API v1

Use JSON under /api/v1 on the loopback server. GET health first. Pass its per-process token as X-Forge-Token on every mutation. Reload after restarting Java. Send a fixed Content-Length of at most 32768 bytes. There is no cross-origin access. The accepted host is 127.0.0.1 or localhost with the actual port. If present, Origin must match the HTTP origin exactly.

| Method and path | Request and response |
| --- | --- |
| GET /health | status and token |
| GET /capabilities | engineError and dockerError are empty strings on successful probes. engineVersion is populated only on success. backendVersion comes from the JAR manifest (development if unpackaged), javaVersion from the active JVM |
| GET /scenarios | Preset name to [scenario v1 or v2](../contracts/README.md) |
| POST /simulations | Scenario → id, scenario, result. Native result includes metrics and events |
| POST /preview | Same without persistence, with an empty ID for the sample |
| GET /simulations | Readable summaries from the 20 newest managed records, newest first. X-CloudForge-Skipped counts unreadable or incompatible files |
| GET /simulations/{id} | Full saved run including configuration for replay |
| GET /campaigns | A flat ordered levels list plus chapters with id, title and ordered level IDs |
| GET or DELETE /progress | Completed level IDs mapped to true, or reset and return an empty object |
| POST /challenges/{id}/validate | Body {"run":"saved-id"} or {"session":"uuid"} or both keys for the capstone → updated progress. Only server-held evidence counts |
| GET /labs | Allowed template IDs and checked session or null |
| POST /labs/{id}/start | first or balance, empty JSON object. Returns 202 and session |
| GET /lab-sessions/{id} | Session state, operation, checkedAt (epoch ms or zero), container text, latest samples, learning flags and error |
| POST /lab-sessions/{id}/actions | {"action":"send","count":6} or action status, reset, stop-b or start-b. Returns 202 |
| DELETE /lab-sessions/{id} | Queue project removal, returns 202 |

Poll the session while STARTING, WORKING or REMOVING. Both session GET routes inspect live states again. READY and DEGRADED describe the latest container and loopback TCP check. An unexpected change or failed inspection returns ERROR. Use status to recheck. ERROR includes diagnostics. INTERRUPTED requires inspection, reset or removal. REMOVED persists in memory only until the next project or process exit. A 202 acknowledges scheduling only. Samples contain status (0 for transport failure), body and elapsed ms.

Application errors include message. Codes include 400 invalid input, 403 browser guard, 404 unknown record, 409 lifecycle or prerequisites, 413 size or transfer encoding, 422 incompatible trace or objective unmet, 429 execution or batch limit, 500 local storage, 502 malformed child response, 503 missing program and 504 timeout. Framework routing errors can use the standard Spring error envelope. Run comparison uses two ordinary submissions differing in policy or probe enablement. The extra preview and list routes avoid filling history on page load and transferring every trace for the history view.

A comparison creates two independent saved runs. If the second submission fails, the first remains in Experiments. Missing or evicted records return 404. Invalid record envelopes return 500. A valid envelope with a mismatched ID, trace or metrics returns 422. Campaign validation uses the same checks as restore.

## Incident evidence

Both native schemas use the same endpoints. The two new presets are incident and crash. Save and preview reject unsupported schema/engine pairs before publication. Historical v1 records are read in place. A list row contains policy, id and summary. Fetch the full record for the precise input, engine version and event stream.

Campaign version 1 retains the six original level objects and adds six more. Chapter membership is an ordered list of IDs. The backend checks earlier prerequisites, permitted fields, validated metrics and actual event order. Use {"run":"saved-id","session":"uuid"} for incident-finale. Caller-supplied metrics and flags cannot earn progress.

Balance sessions expose evidence.baseline, evidence.degraded and evidence.recovery. Each has counts a, b, transportErrors, httpErrors and other plus latest, a bounded sample list. stopAt and restartAt are host epoch milliseconds after verified operations, zero if absent. repeat indicates an incomplete cycle. The old checklist fields are derived for compatibility. See [CloudLab](CLOUDLAB.md).
