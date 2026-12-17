# Native engine

Build and test with `bash scripts/native.sh` (Node runs the independent CLI test). Try `engine/build/cloudforge < scenarios/crash.json`. See the [contract](../contracts/README.md) and [simulation model](SIMULATION_MODEL.md).

`src/scenario.cpp` validates both JSON and hand-built scenarios. Each invocation owns a fresh router, integer virtual clock, priority queue, worker deques, request states and trace. `src/engine.cpp` represents scheduled work as completion, change, probe round or arrival. A completion carries the request ID. A crash terminates its owner immediately. A stale heap entry can never finish another request, create latency or extend the duration. The 3 s event-loop guard and 5 s process timeout abort a run without returning partial results.

## Bounds

Let N be arrivals, S workers, F physical changes and P probe rounds. The heap processes at most H = 2N + F + P entries, including cancelled finishes. Scheduling costs O(H log(H+1)), routing O(NS) worst case, probing O(PS), and latency sorting O(N log(N+1)). A healthy round-robin choice costs O(1). Weighted and least outstanding scan the workers. Each request enters and leaves its deque at most once. Space is O(H + S + E) including E output events.

At most five events per request, 24 changes, 1200 probes and at most one eligibility transition per probe yield a conservative bound of 4924 events below the 5000 limit. A tighter observation is that each transition also needs a physical change since the previous one. With 24 ASCII ID characters, times at most eight digits and bounded payload fields, each compact event fits within 256 bytes. Even 5000 such events plus 8 KiB for six workers and the envelope fit within 1.5 MiB. The large CLI fixture emits 3742 events (584630 bytes with this serializer). The supervisor allows the larger stdout limit only on incident calls. Run files allow 1600 KiB including scenario and envelope. Other files retain their 600000 byte limit.

## Independent checks

- The v1 reference uses finish times and share deficits across 160 fixed-seed trials. The 500-request boundary at 30000000 ms with a 60000 ms server drains at 60000000 ms. Summed latencies require a wide accumulator.
- The separate Node CLI oracle advances one virtual millisecond at a time, with one ordered line per worker, probe history and share deficits. It compares the entire event stream and metrics for fixed cases and 120 random trials. The seed and first difference are reported on failure.
- Java consumes expected transitions in order. It scans current owners for the next finish, computes policy ranks independently and rejects extra events, fields and inconsistent metrics. The browser reconstructs a prefix in O(E × S) time. The full trace is bounded and the trace tab renders a window of at most 150 rows.
