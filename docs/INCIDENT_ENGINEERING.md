# Incident engineering in CloudForge 0.3.0

A router can keep sending traffic to a failed server. It can also keep a recovered server out of rotation. To investigate either case, compare the timestamp of a physical change with the timestamp of the corresponding routing decision.

## Reading a timeline

Open **Explore failure scenarios** from Home. The [preset](../scenarios/incident.json) has two 20 ms workers. B is down from 70 to 210 ms. A probe runs every 20 ms. One failed probe excludes B and two consecutive successful probes restore it.

| Event | B physically | B in rotation | Interpretation |
| --- | --- | --- | --- |
| Initial | Up | Yes | B can accept work |
| Down at 70 ms | Down | Yes | B loses active and waiting work. A new assignment to B fails |
| Excluded at 80 ms | Down | No | Detection took 10 ms. The next assignment skips B |
| Up at 210 ms | Up | No | The first positive sample at 220 ms is insufficient |
| Re-admitted at 240 ms | Up | Yes | Recovery recognition took 30 ms |

The timeline uses completed trace events. At a shared timestamp the engine handles completions, physical changes, probe rounds, then arrivals. Step through a probe and its eligibility change separately. A failure and recovery entirely between probes may go undetected. A later crash starts a fresh incident window for analysis. Never use another window's detection to explain the current one.

Probes are instantaneous, start at one interval and run through the observation endpoint. At most 200 rounds on six workers produce 1,200 samples. Requests still in service or waiting drain after observation. Read the [wire contract](../contracts/README.md) for bounds, the [model](SIMULATION_MODEL.md) for ties, resets and metric definitions, and the [engine notes](ENGINE.md) for complexity and independent checks.

## A hand calculation

Run `engine/build/cloudforge < scenarios/crash.json` after building. A has one waiting slot and 10 ms service. Request 1 begins, 2 waits and 3 is rejected. At 5 ms A crashes. Request 1 loses its first 5 ms of service and 2 loses its place. The router still assigns 4 to A at that timestamp. Detection at 10 ms leaves 5 and 6 without a target. At 20 ms A returns before the probe and arrival. Requests 7, 8 and 9 finish at 30, 40 and 50 ms.

This accounts for all nine arrivals. There are three completions, one capacity rejection and five failures. Only seven requests received an assignment. The failure counts are one interrupted, one queued loss, one unavailable target and two with no eligible target. Peak queue is one. The final queue and processing counts are zero. Busy time is 5 + 30 = 35 ms over 50 ms. Successful latencies are 10, 15 and 20 ms, yielding a 15 ms mean and 20 ms nearest-rank P95. Throughput is 60 completions/s and success is 3/9. A cancelled finish contributes nothing.

## Two controlled experiments

These are virtual-time results from the native CLI. Each pair uses identical inputs except for the stated setting. Latencies include waiting and service for successful requests only.

| Mission and setting | Completed | Rejected | Failed | Success | Mean ms | P95 ms | Completed/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 08 · checks off | 6 | 0 | 2 | 75% | 20 | 20 | 18.75 |
| 08 · checks on | 8 | 0 | 0 | 100% | 20 | 20 | 25 |
| 09 · round robin | 6 | 2 | 0 | 75% | 40 | 100 | 24 |
| 09 · least outstanding | 8 | 0 | 0 | 100% | 21.25 | 100 | 32 |

**Detection.** Arrivals are 40 ms apart. Without probes, round robin sends requests 4 and 6 to the unavailable B. With one failure and one success required, B is excluded at 80 ms and re-admitted at 220 ms. A can serve the intervening traffic. The observation window is 320 ms. The identical P95 hides two lost requests in the first run. This mission uses a lower recovery threshold than the Home sample.

**Routing.** A takes 10 ms, B takes 100 ms and neither can queue. Round robin attempts busy B twice. Least outstanding counts active plus waiting requests, favoring A on ties. A serves seven and B one. The algorithm never reads service time. Reordering tied workers could change the result. Both runs last 250 ms. With eight or fewer successes P95 selects the slowest successful request.

Reproduce both pairs from the repository root with Node 24 and the built CLI.

```bash
node <<'JS'
const { execFileSync } = require('node:child_process');
const { levels } = require('./campaigns/reliability.json');
for (const index of [1, 2]) {
  for (const change of [false, true]) {
    const s = structuredClone(levels[index].initial);
    if (index === 1) s.healthChecks.enabled = change;
    else if (change) s.policy = 'leastOutstanding';
    const run = JSON.parse(execFileSync('engine/build/cloudforge', {input: JSON.stringify(s)}));
    console.log(levels[index].id, s.policy, s.healthChecks.enabled, run.metrics);
  }
}
JS
```

## Academy walkthrough

Checkpoint Alpha unlocks Chapter II independently of the Chapter I lab. Each validation reopens a saved run, audits the trace and checks that locked fields still match the lesson. A prediction gives practice only. Try the initial configuration before applying the solutions below.

| Mission | Passing investigation |
| --- | --- |
| 07 · When Servers Fail | Run the fixed case. Locate B's physical changes and two unavailable failures |
| 08 · Detect the Unexpected | Enable the configured 20 ms checks with thresholds 1 and 1. All eight finish |
| 09 · Choose the Right Route | Switch to least outstanding. Check that B still serves one request |
| 10 · Survive the Traffic Surge | Keep round robin. Give both workers three waiting places. Four waves of two finish at 20, 40, 60 and 80 ms |
| 11 · Recover Gracefully | Set recovery threshold to two. B returns to rotation at 240 ms instead of 300 ms and serves a later request |
| 12 · The Production Incident | Keep round robin, allow two waiting on each worker and enable 20 ms checks with both thresholds one. A handles the three-request burst during exclusion. All 12 finish with P95 60 ms. Verify the physical lab sequence below |

## Measured recovery

Use **CloudLab → Load balancing**. Collect HTTP 200 responses from A and B. Stop B, wait for DEGRADED, then collect a successful response from A. Restart B and collect a new successful B response. Review all three phases. Validate the capstone with the saved run and current session. Into Reality can use this same verified session before removal. Use **Stop & remove** when finished.

Nginx uses passive upstream failure handling and may retry. A successful response cannot tell you how many upstream attempts occurred. These wall-clock observations are separate from the simulated active probes, fixed service times and single routing attempt. They do not measure real cloud performance. See [lab recovery and evidence retention](CLOUDLAB.md).
