# Architecture and decision record

1. Keep the simulation in an independent C++20 process. One bounded JSON exchange per run trades process startup cost for isolation, deterministic tests and independent builds.
2. Use one local Spring Boot process as the trust boundary. It owns process supervision, persistence, challenge decisions and Docker access. React consumes the same-origin API. Only the native trace drives playback.
3. Start with versioned local files and a single writer. Small caps make full replacement practical. Introduce a transactional store before supporting multiple writers.
4. Keep real measurements in separate, explicitly launched Compose sessions. Simulator time and HTTP round trips have different semantics.

## Boundaries and extensions

The Java API admits two simulations at a time. Processes drains stdout and stderr concurrently on virtual threads. TraceAudit checks integer types and bounds before launch, then reconstructs FIFO service, completion ties, queue depth, request counts, utilization and latency from native events. It checks new engine output and saved runs. Routing remains in C++ and has an independent test oracle. The browser folds recorded events. A changed draft cannot update the recorded canvas or satisfy validation by itself.

Store is the replacement boundary for persistence. FilesStore wraps objects in a version 1 envelope, writes a same-directory temporary file and atomically replaces the record. Limits are 600000 bytes per record, 20 full experiments (including each saved scenario), one progress map and one active lab. History serializes insertion and eviction, manages only timestamp-and-UUID run files and skips damaged records when projecting summaries. Damaged managed files count toward the 20-file limit and can age out. The single-process lock does not support multiple servers sharing a directory. Atomic rename does not guarantee durability across power loss. Missing progress means no levels completed. On corruption stop Java, back up the directory, restore the named file or move it aside. Recover any orphaned lab first.

To add a level edit campaigns/fundamentals.json. Use a unique ID, earlier prerequisites, initial native scenario, allowed keys, conditions, objective, hint and explanation. The sandboxed editor uses policy, traffic, count (server count), serviceMs, capacity and weight. Campaign.check independently compares saved configuration to the baseline. It recognizes completed, policy, servers, minQueue, minRejected and maxP95. A new condition needs a validator and positive and negative tests. labRecovered uses session evidence instead. Add a browser walkthrough to ensure the objective is reachable. Progress is educational, editable by the local machine owner and not a credential.

## Lab lifecycle

Labs publishes immutable-by-convention snapshots. A single worker owns each operation and mutates a private copy. Container inspection runs outside the lifecycle lock. An inspection that overlaps an action cannot overwrite the newer snapshot. The recovery file contains only project identity and is written before starting Docker work. On restart the server requires fresh inspection and fresh challenge evidence. See [CloudLab recovery](CLOUDLAB.md).

## Frontend workspace

- `main.tsx` loads local fonts, styles and the React root. `app/App.tsx` composes screens with hash navigation. The hash stays in the browser, so reloading a route needs no Spring fallback. The shell and settings share device preferences and independent backend, engine and Docker observations.
- `model.ts` owns the same-origin JSON client, health token, request timeout, scenario types and pure trace fold. `app/environment.ts` loads campaign definitions, presets and progress. A successful challenge response replaces the progress map. No browser preference grants completion.
- `learning/` contains the welcome screen, path, lesson text and mission phases. Playground and the active mission each have an independent `useWorkbench` state. Leaving a screen stops replay timers. Session drafts live in memory. Restoring a different experiment prompts before replacing unsaved edits.
- `simulation/` splits configuration, inspection, topology and playback. Replay owns its own clock and memoizes the applied prefix by trace, scenario and index. It remounts for a new recording. The dock renders up to 100 applied and 50 upcoming events around the playhead, and at most 500 request records. Only small queues draw individual slots. Larger queues use a meter and expandable ID list.
- `lab/useLab.ts` keeps session observations and pending operations above page navigation. Polls stop on failure, removal and effect cleanup. Reopening CloudLab does not start another project. `experiments/` ignores stale fetch results on selection changes. It compares the actual arrival schedules and ordered worker parameters before attributing a difference to routing.
- `shared/` contains keyboard tabs, a native modal, feedback controls, hardware and illustration SVGs. All assets, including the appearance bootstrap, are local. The API, native engine, lab templates and browser guard remain unchanged by this redesign.
