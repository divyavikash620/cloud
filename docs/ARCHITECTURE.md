# Architecture and decision record

1. Keep the simulation in an independent C++20 process. One bounded JSON exchange per run trades process startup cost for isolation, deterministic tests and independent builds.
2. Use one local Spring Boot process as the trust boundary. It owns process supervision, persistence, challenge decisions and Docker access. React consumes the same-origin API. Only the native trace drives playback.
3. Start with versioned local files and a single writer. Small caps make full replacement practical. Introduce a transactional store before supporting multiple writers.
4. Keep real measurements in separate, explicitly launched Compose sessions. Simulator time and HTTP round trips have different semantics.

## Boundaries and extensions

The Java API admits two simulations at a time. Processes drains stdout and stderr concurrently on virtual threads. Engine checks the version, event order, limits, key metric types and request counts before saving. The browser folds recorded events. A changed draft cannot update the recorded canvas or satisfy validation by itself.

Store is the replacement boundary for persistence. FilesStore wraps objects in a version 1 envelope, writes a same-directory temporary file and atomically replaces the record. Limits are 600000 bytes per record, 20 full experiments (including each saved scenario), one progress map and one active lab. Summaries are projected on read. The single-process lock does not support multiple servers sharing a directory. Atomic rename does not guarantee durability across power loss. Missing progress means no levels completed. On corruption stop Java, back up the directory, restore the named file or move it aside. Recover any orphaned lab first.

To add a level edit campaigns/fundamentals.json. Use a unique ID, earlier prerequisites, initial native scenario, allowed keys, conditions, objective, hint and explanation. The sandboxed editor uses policy, traffic, count (server count), serviceMs, capacity and weight. Campaign.check independently compares saved configuration to the baseline. It recognizes completed, policy, servers, minQueue, minRejected and maxP95. A new condition needs a validator and positive and negative tests. labRecovered uses session evidence instead. Add a browser walkthrough to ensure the objective is reachable. Progress is educational, editable by the local machine owner and not a credential.
