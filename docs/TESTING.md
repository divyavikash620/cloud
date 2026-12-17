# Validation and manual acceptance

Run from the root after installing the prerequisites in [README](../README.md). Use a separate test data directory. Browser tests write history and progress. Never point them at your working session.

```bash
bash scripts/build.sh
(cd frontend && npx playwright install --with-deps chromium)
CLOUDFORGE_DATA="$(mktemp -d)" bash scripts/start.sh
```

From a second terminal at the root, run `cd frontend && npm test`. Use CHROMIUM=/absolute/path/to/chromium to use an installed browser. Stop Java after the tests. The normal suite skips real Docker integration. Browser tests use intercepted responses to exercise unavailable capabilities, an expired history selection, a skipped-record warning and loss of a lab status poll. The simulation results come from the native engine. Real lab tests require the Docker opt-in.

To opt into real Docker from the root, verify the default daemon and create a fresh application test instance as above. These commands may pull the pinned image.

```bash
(cd backend && TEST_NATIVE=1 TEST_DOCKER=1 mvn test)
(cd frontend && TEST_DOCKER=1 npm test)
```

Run browser cases together, in order. The practical case depends on the first five levels. Both Docker suites clean up by session ID. If the runner is interrupted, follow [recovery](CLOUDLAB.md). Push and pull request CI runs the default checks. Dispatch Verify CloudForge manually with docker selected for Docker coverage.

## What the tests establish

- `bash scripts/native.sh` runs both CTest targets, compares repeat CLI output for each preset and checks malformed, duplicate, oversized, deeply nested and NUL-containing input. Reference trials use seed `0xC10DF0`. A failure identifies its trial and field.
- `(cd backend && TEST_NATIVE=1 mvn test)` checks the actual engine boundary, altered traces, bounded eviction and partially damaged history. The default Docker tests simulate capability failures and cleanup retries. With `TEST_DOCKER=1`, the suite also stops a real container externally, reopens the recovery record, checks HTTP behavior and verifies removal.
- `(cd frontend && npm test -- tests/reliability.spec.ts)` against a running test instance independently checks FIFO occupancy at every prefix of a native trace, reset during playback, repeated execution, history recovery and failure of an active status poll.

## Manual acceptance

- [ ] Run scripts/native.sh. Compare repeated CLI results, reject a negative service time and inspect null rates for an empty arrivals array.
- [ ] Open Playground. Compare Unequal machines. Expect assignments 12/12 and 18/6, completed counts 21 and 24, P95 values 448 and 120 ms. At the end, verify completed plus rejected equals arrivals and all queues and workers are idle.
- [ ] Change service time, capacity, server count, arrival pattern and policy. Verify changes leave recorded state intact until a new run. Try a burst and check the FIFO queue and rejection event.
- [ ] Play, pause, step both ways, reset, change speed, seek the last event and restore a run from Experiments. Compare final server counts with metrics.
- [ ] Use keyboard navigation and a narrow viewport. Check that the canvas scrolls and all actions remain reachable.
- [ ] Start the first level, validate, refresh and check unlocks. Confirm the wrong configuration fails before completing Checkpoint Alpha. Replay a level. Reset progress only on disposable data.
- [ ] Start with Docker disabled. Confirm lab controls are unavailable and a native run still succeeds. Try a missing engine path and check the visible diagnosis.
- [ ] With Docker enabled, follow both lab exercises. Validate Into Reality, reset and remove. Confirm no resources remain for the session using compose ps and network labels.
- [ ] Restart Java with an active lab. Verify INTERRUPTED, refresh status, send a request and remove. Confirm another project is untouched.
- [ ] Check a wrong Host, foreign Origin and missing mutation token each return 403.

The frontend suite accepts PLAYWRIGHT_BASE_URL to target a separate loopback instance. For example, start the packaged backend from backend/ with `CLOUDFORGE_DATA="$(mktemp -d)" java -jar target/cloudforge-0.2.0.jar --server.port=8084`. From frontend/ run `PLAYWRIGHT_BASE_URL=http://127.0.0.1:8084 npm test`. Set TEST_DOCKER=1 for both real lab workflows. The UI cases cover persistent themes, keyboard inspection and event selection, zoom, draft reset, invalid and empty workloads, and a narrow reduced-motion viewport.

## Product experience acceptance

Start with an empty temporary application data directory. Use the normal single-worker test order. The first experience test verifies empty history, the campaign test completes the simulation missions and the last test resets disposable progress. The Docker cases are opt-in. To also capture a local review set, run from `frontend/` with an isolated server already running.

```bash
review_dir="$(mktemp -d)"
echo "$review_dir"
REVIEW_DIR="$review_dir" TEST_DOCKER=1 npm test
```

Omit `TEST_DOCKER=1` to skip the two real Docker browser cases. Omit `REVIEW_DIR` for normal CI. The optional screenshots include Home, Academy, Mission, Playground, CloudLab, Experiments and Settings in both themes. Other captures show comparison, replay, six servers, challenge failure, validated debrief and responsive layouts. The two images named `*-unavailable-fixture` use intercepted capabilities. The active lab capture requires real HTTP responses.

- Verify that the welcome illustration stays static. Check all three appearance modes and change device theme in System mode.
- At 1920×1080, 1440×900, 1366×768 and 1280×720, verify the playground timeline is in view. At 768 and 390 px, inspect the stacked regions, mobile drawer and narrow topology. At high zoom, scroll inside the canvas or use Fit to view.
- Select a worker, remove it from the draft and inspect the recorded worker again. Its historical identity must stay visible. Compare the queue IDs with the Requests table at a chosen event. Check an empty workload and the 2,499-event boundary.
- On a real lab, navigate away and back while starting. Stop B, send a batch, restart B and verify recovered responses before validation. Remove the project and confirm its labeled containers and network are gone.
- Treat unexpected runtime errors as failures. Expected HTTP failures include the invalid challenge, expired run and forced loss of a status poll. Inspect browser logs if a workflow fails.

The baseline before the experience rebuild passed both CTest targets, 16 Java tests and 14 Chromium tests with Docker enabled on Linux. Browser screenshots are review artifacts and stay outside source control.

## Local verification of the redesign

On Linux x86-64 with JDK 21, Node 24 and Chromium, the Docker-enabled build passed both CTest targets and all 16 Java tests. The full browser run passed all 19 cases with no skips. The practical exercise observed HTTP responses from both backends, stopped B, checked A, restarted B and validated recovery. No lab containers or networks remained after cleanup. These results cover the local Linux setup. Windows with WSL 2 and Docker Desktop still needs a separate run.
