# CloudForge 0.1 implementation checklist

- [x] A. Discrete-event core, versioned CLI, RR and smooth WRR, metrics, repeatability and CTest
- [x] B. Supervised process, local API, scenario editor, SVG replay, comparison, history and browser smoke test
- [x] C. Data-driven Cloud Fundamentals, outcome validation and persistent checkpoints
- [x] D. Optional Docker detection, two reviewed labs, failure, recovery and cleanup
- [x] E. Practical checkpoint, acceptance tests, CI and operator documentation

## Verified baseline and limits

Linux x86-64, GCC 14, CMake 3.31.6, JDK 21, Maven 3.9.11, Node 24, Chromium, rootless Docker 29 and Compose 2.40. CTest, Java integration and browser tests ran locally with the Docker opt-in. The workflow is configured. Hosted CI, Windows and macOS have not been verified.

- One fixed topology, 1–6 workers, 500 requests, 2500 events, explicit or constant arrivals. No service concurrency within a worker.
- Final metrics stay fixed during replay. The stream shows the latest 100 applied events. Seek earlier to inspect older entries. Full bounded trace retained.
- The 20 most recent runs include their scenarios. No separate named scenario library. One writer, one active lab, no multi-user isolation.
- Only the local default Docker endpoint is supported. Slow pulls can time out. A crash may require manual project cleanup. A daemon probe does not guarantee resource limits are enforced.
- Challenge validation checks outcomes. It cannot prove that a learner read the trace or understood the explanation.

## Next milestone

- [ ] Harden this slice before expanding scope. Exercise Windows through WSL, macOS and Linux in CI. Test restart recovery and daemon interruption automatically, including abandoned projects.
- [ ] Add randomized conservation and trace-prefix tests against a small independent reference model. Include regressions for the largest allowed workload.
- [ ] Test keyboard and screen-reader use with learners. Improve overload diagnostics and support exporting a reproducible experiment bundle.
