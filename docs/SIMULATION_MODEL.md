# Request model · version 1

All times are nonnegative integer milliseconds. One arrival is one request. A fixed interval of zero creates a burst. The scheduler pops by (time, completion before arrival, insertion order). One pop emits a contiguous group of events. Completion immediately starts the oldest waiter before another arrival can take the slot. Arrivals are processed in input order, even when simultaneous. Sequence numbers in the trace are emission indices starting at zero.

Round robin cycles through servers in declaration order. Smooth weighted round robin adds each positive weight to its running score, picks the highest score (first wins ties), then subtracts total weight from the winner. Scores start at zero. Both advance on every assignment. One worker per server runs to completion. Capacity counts FIFO waiters only. A busy server with a full queue rejects immediately. No retries, network costs, warmup or health logic.

Metrics cover virtual zero through last completion, including initial idle periods. At the end arrived = completed + rejected + queued + processing. The last two are zero after draining. Inside an arrival event group the request may still be in routing. Assigned includes rejected. Throughput is completed per second. Busy time sums completed service durations, utilization is busy time divided by observation time. Peak queue is the largest single queue depth. Latency includes waiting and service for completed requests. P95 is nearest rank at ceil(0.95 N). Empty workloads give null rates, utilization and latencies.

## Determinism and replay

Within a given engine version, identical valid inputs produce the same event order and metrics. Declaration order matters for ties. The engine resets routing scores on each execution. Run IDs and wall-clock times are assigned separately. A timeout fails the execution without publishing a partial trace. Docker timings and response order are measured and may vary.

An index of zero applies no events. Index k applies events 0 through k−1, including any partial arrival or completion group. An idle server may still show a waiter between completion and the following service start. Reset stops playback. Seeking reconstructs from the beginning, so backward seeks do not depend on prior play speed. The results panel summarizes the entire experiment at every index.

## Version 2 incident semantics

All workers begin physically up and eligible. For equal times process completions by scheduling order, physical changes by input order, a probe round by worker declaration order, then arrivals by input order. Each group runs contiguously. A completion starts its oldest waiter immediately, so a crash at that timestamp can interrupt the new owner with zero additional busy time. A down transition interrupts active service and drains waiting requests as losses in FIFO order. Recovery restores no requests.

Probes start at one interval and include the observation endpoint if divisible. A failed probe resets successes and increments failures up to the failure threshold. A passing probe does the converse up to the recovery threshold. Only reaching the applicable threshold changes eligibility. Physical changes alone leave eligibility and streaks intact. Disabled checks leave every server eligible. Probes are idealized, instantaneous and independent of request outcomes.

Round robin skips ineligible positions and advances past the selected worker only. Weighted selection uses eligible weights only and resets all scores on membership changes, preventing stale credits after recovery. Least outstanding minimizes active plus waiting requests among eligible servers. Declaration order breaks ties. It has no knowledge of service speed. A full queue rejects even if another worker is free. There is no alternate attempt.

| Outcome | Cause |
| --- | --- |
| REQUEST_REJECTED | Selected live worker's waiting room is full |
| NO_HEALTHY_SERVER | No eligible target, no assignment |
| SERVER_UNAVAILABLE | Selected worker is down |
| IN_FLIGHT_INTERRUPTED | Crash during service |
| QUEUE_LOST | Crash while waiting |

After observation, admitted requests drain without further probes. Duration is max(observationEndMs, last terminal time). A cancelled callback cannot extend it. Busy time includes partial service. Successful requests alone contribute latency, including waiting. Rates use the full duration. Success rate is completed / arrived, null with no arrivals. Empty v2 runs have zero throughput and utilization because the observation is positive. No completions means null average and P95. A successful P95 says nothing about lost traffic.

At drain, arrived = completed + rejected + failed. Assigned equals completed + rejected + assigned failures for each worker. Failed includes unassigned losses globally. Intermediate prefixes also include newly arrived, routed, active and waiting requests. The timeline follows actual emitted order even inside a group. See [worked examples](INCIDENT_ENGINEERING.md).
