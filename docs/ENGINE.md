# Native engine

Run `bash scripts/native.sh` from the root. Run `engine/build/cloudforge < scenarios/unequal.json` for a single result. See [model](SIMULATION_MODEL.md) and [contracts](../contracts/README.md).

The clock jumps between scheduled transitions. The min-heap stores arrivals and outstanding completions. Each server owns a deque. Request records have value semantics. A fresh strategy, metrics collector and trace belong to each invocation. For N requests and S servers, scheduling and percentile sorting cost O(N log N), smooth selection O(NS), ordinary selection O(N). Storage is O(N+S) including output. The wall deadline only aborts runaway processing.

To extend routing, implement LoadBalancingStrategy::select using read-only graph state and per-run strategy state. Register it in LoadBalancer, extend Scenario parsing and the policy union/selector, and test tie handling, saturation and repeatability. Version the contract when semantics change.

Replay folds a prefix from empty state in O(events × servers), independent of playback speed. For larger workloads store validated periodic snapshots keyed by engine version and run ID, then fold only the delta from the nearest prior snapshot.
