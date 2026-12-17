# Validation and manual acceptance

Run from the root after installing the prerequisites in [README](../README.md). Use a separate test data directory. Browser tests write history and progress. Never point them at your working session.

```bash
bash scripts/build.sh
(cd frontend && npx playwright install --with-deps chromium)
CLOUDFORGE_DATA="$(mktemp -d)" bash scripts/start.sh
```

From a second terminal at the root, run `cd frontend && npm test`. Use CHROMIUM=/absolute/path/to/chromium to use an installed browser. Stop Java after the tests. The normal suite skips real Docker integration. Browser tests substitute capability responses only for the two unavailable-state checks.

To opt into real Docker from the root, verify the default daemon and create a fresh application test instance as above. These commands may pull the pinned image:

```bash
(cd backend && TEST_NATIVE=1 TEST_DOCKER=1 mvn test)
(cd frontend && TEST_DOCKER=1 npm test)
```

Run browser cases together, in order. The practical case depends on the first five levels. Both Docker suites clean up by session ID. If the runner is interrupted, follow [recovery](CLOUDLAB.md). Push and pull request CI runs the default checks. Dispatch Verify CloudForge manually with docker selected for Docker coverage.

## Manual acceptance

- [ ] Run scripts/native.sh. Compare repeated CLI results, reject a negative service time and inspect null rates for an empty arrivals array.
- [ ] Open Playground. Compare Unequal machines. Expect assignments 12/12 and 18/6, completed counts 21 and 24, P95 values 448 and 120 ms. Sum completed, rejected, queued and processing to confirm conservation.
- [ ] Change service time, capacity, server count, arrival pattern and policy. Verify changes leave recorded state intact until a new run. Try a burst and check the FIFO queue and rejection event.
- [ ] Play, pause, step both ways, reset, change speed, seek the last event and restore a run from History. Compare final server counts with metrics.
- [ ] Use keyboard navigation and a narrow viewport. Check that the canvas scrolls and all actions remain reachable.
- [ ] Start the first level, validate, refresh and check unlocks. Confirm the wrong configuration fails before completing Checkpoint Alpha. Replay a level. Reset progress only on disposable data.
- [ ] Start with Docker disabled. Confirm lab controls are unavailable and a native run still succeeds. Try a missing engine path and check the visible diagnosis.
- [ ] With Docker enabled, follow both lab exercises. Validate Into Reality, reset and remove. Confirm no resources remain for the session using compose ps and network labels.
- [ ] Restart Java with an active lab. Verify INTERRUPTED, refresh status, send a request and remove. Confirm another project is untouched.
- [ ] Check a wrong Host, foreign Origin and missing mutation token each return 403.
