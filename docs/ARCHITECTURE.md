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

- `main.tsx` coordinates API calls, the editable draft, saved comparison results and challenge validation. `Shell` owns navigation. `ThemeToggle` applies a theme to the document root and saves only the preference under `cloudforge.theme`. Dark is the default. If storage is blocked, switching still works until reload.
- Shared typography, color tokens and focus states live in `style.css`. Layout rules are split between `workspace.css` and `pages.css`. Both themes use the same SVG geometry. Hardware illustrations use fixed material colors, while labels, connections, state indicators and controls use theme tokens.
- `Editor` changes the draft. `Replay` owns the event index and playback timer. `Topology` folds the native trace through the selected event. The metrics always summarize the full run. The initial sample is paused partway through to expose a routing decision. Select a server to focus its draft settings, or use the arrow keys within the event list and Enter to seek. Zoom and fullscreen affect only presentation.
- History and comparison reuse the same row and units. Campaigns and CloudLab share objective feedback. A saved checkpoint unlocks later levels, while a new attempt requires fresh validation. Lab status and HTTP results come only from the existing API.
- On narrow screens the inspector stacks below the diagram and above the results. This increases scrolling but keeps the topology and controls readable. At high zoom or with many servers, scroll inside the topology. Fullscreen appears only when the browser supports it. Reduced motion disables decorative transitions and path movement without disabling manual or timed replay.
