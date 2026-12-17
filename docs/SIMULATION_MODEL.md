# Request model

All times are nonnegative integer milliseconds. One arrival is one request. A fixed interval of zero creates a burst. The scheduler pops by (time, completion before arrival, insertion order). One pop emits a contiguous group of events. Completion immediately starts the oldest waiter before another arrival can take the slot. Arrivals are processed in input order, even when simultaneous. Sequence numbers in the trace are emission indices starting at zero.

Round robin cycles through servers in declaration order. Smooth weighted round robin adds each positive weight to its running score, picks the highest score (first wins ties), then subtracts total weight from the winner. Scores start at zero. Both advance on every assignment. One worker per server runs to completion. Capacity counts FIFO waiters only. A busy server with a full queue rejects immediately. No retries, network costs, warmup or health logic.

Metrics cover virtual zero through last completion, including initial idle periods. At the end arrived = completed + rejected + queued + processing. The last two are zero after draining. Inside an arrival event group the request may still be in routing. Assigned includes rejected. Throughput is completed per second. Busy time sums completed service durations, utilization is busy time divided by observation time. Peak queue is the largest single queue depth. Latency includes waiting and service for completed requests. P95 is nearest rank at ceil(0.95 N). Empty workloads give null rates, utilization and latencies.

## Determinism and replay

Within a given engine version, identical valid inputs produce the same event order and metrics. Declaration order matters for ties. The engine resets routing scores on each execution. Run IDs and wall-clock times are assigned separately. A timeout fails the execution without publishing a partial trace. Docker timings and response order are measured and may vary.

An index of zero applies no events. Index k applies events 0 through k−1, including any partial arrival or completion group. An idle server may still show a waiter between completion and the following service start. Reset stops playback. Seeking reconstructs from the beginning, so backward seeks do not depend on prior play speed. The results panel summarizes the entire experiment at every index.
