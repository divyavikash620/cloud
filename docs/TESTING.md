# Verification and manual acceptance

## Repeatable Linux or WSL 2 run

Follow [installation](../README.md) to obtain a clean checkout. Run from the root. The release smoke test expects the same clean Git revision at build and test time. Keep logs and captures outside the checkout. Integration tests write history, change progress and exercise removal. **Never target your working session.** Stop any earlier instance first.

Terminal 1 in Ubuntu builds, compares packaged assets, then starts an empty disposable instance.

```bash
git status --short --branch
git rev-parse HEAD
bash scripts/build.sh
(cd frontend && npx playwright install --with-deps chromium)
export CLOUDFORGE_DATA="$(mktemp -d)"
echo "$CLOUDFORGE_DATA"
bash scripts/start.sh
```

Terminal 2 in Ubuntu runs the standard browser suite from the checkout root.

```bash
curl -fsS http://127.0.0.1:8080/api/v1/capabilities
(cd frontend && npm test)
```

Stop Java with Ctrl+C. Keep the printed data directory for diagnosis if needed. The normal suite skips real Docker tests. To use a preinstalled browser, set `CHROMIUM=/absolute/path/to/chromium`. For an alternate port, start from backend/ with `CLOUDFORGE_DATA="$(mktemp -d)" java -jar target/cloudforge-0.3.0.jar --server.port=8084` and supply `PLAYWRIGHT_BASE_URL=http://127.0.0.1:8084` to npm test.

## Real Docker run and WSL 2 acceptance

From PowerShell check the Ubuntu distribution is version 2. Enable Docker Desktop's Linux engine and WSL integration for this distribution. Run these checks in Ubuntu as your normal user. They may pull the pinned image. The following commands assume the clone location in the README. Start with a free port and a new data directory.

```powershell
wsl --list --verbose
wsl --version
```

Terminal 1 in Ubuntu uses the same build with the real Java lab integration enabled.

```bash
cd "$HOME/cloudforge-v03"
source "$HOME/.nvm/nvm.sh"
nvm use 24
docker --context default version --format '{{.Server.Os}} {{.Server.Version}}'
docker --context default compose version --short
TEST_DOCKER=1 bash scripts/build.sh
(cd frontend && npx playwright install --with-deps chromium)
export CLOUDFORGE_DATA="$(mktemp -d)"
echo "$CLOUDFORGE_DATA"
bash scripts/start.sh
```

Terminal 2 in Ubuntu exercises the whole product in a single-worker browser run. The first case checks empty history. Later missions depend on the earlier progression cases. The last case resets only the test instance's progress.

```bash
cd "$HOME/cloudforge-v03"
source "$HOME/.nvm/nvm.sh"
nvm use 24
git rev-parse HEAD
curl -fsS http://127.0.0.1:8080/api/v1/capabilities
review_dir="$(mktemp -d)"
echo "$review_dir"
(cd frontend && REVIEW_DIR="$review_dir" TEST_DOCKER=1 npm test)
docker --context default ps -a --filter name=cf- --format '{{.Names}}'
docker --context default network ls --filter name=cf- --format '{{.Name}}'
```

In Windows Chrome open http://127.0.0.1:8080/ and compare Settings against the printed checkout hash and all three 0.3.0 versions. Try the Home outage sample. If a lab remains after an interruption, match its exact ID before following [recovery](CLOUDLAB.md). Existing unrelated resources must remain untouched. Stop the test server after acceptance. Omit REVIEW_DIR for normal CI. Review captures stay outside Git. Names ending in `-unavailable-fixture` show deliberately intercepted negative tests.

## What the gates check

- `bash scripts/native.sh` runs three CTest targets plus repeated preset executions and malformed CLI inputs. The original independent model runs 160 trials with seed 0xC10DF0. The incident oracle advances one millisecond at a time for small cases, comparing ordered transitions and metrics on fixed cases and 120 random trials with seed 0x1C1DE. The hand case and a 3,742-event boundary run check arithmetic and bounds. See [the model](SIMULATION_MODEL.md).
- `(cd backend && TEST_NATIVE=1 mvn test)` verifies real engine execution, altered traces, constraints, prerequisites, rejected and passing mission evidence, read compatibility and eviction. The legacy fixtures use actual 0.1.0 and 0.2.0 CLI output. The opt-in Docker test inspects external changes, reset, recovery and cleanup.
- Playwright exercises the real Spring application and C++ engine. It checks sample, draft and saved-run isolation, prefix reconstruction, keyboard seeking, crash ownership, incident comparison and both learning chapters. Negative tests intercept unavailable capabilities, lost polling, expired history, damaged-file warnings and a rejected second submission. Cutover testing checks Settings against the checkout and opens an actual version 2 recording from Home.
- Three opt-in browser cases cover real HTTP requests, the combined capstone and JVM interruption. The restart case kills only its test JVM, reopens its data with Docker access disabled for that JVM, verifies cleanup failure and restores access in a new JVM. It verifies that removing the interrupted project leaves a separately created control project's container and network IDs intact, then cleans up that control. Never interrupt a shared daemon for this test.
- The [workflow](../.github/workflows/verify.yml) uses Ubuntu 24.04, Java 21, Node 24 and a temporary browser data directory. Push and pull request checks use the standard suite. Use manual dispatch with the Docker option for real labs on an isolated runner.

## Manual review checklist

- [ ] Compare Unequal machines. Expect 21 versus 24 completions and P95 448 versus 120 ms. Reopen both records. Confirm an edited draft cannot alter the displayed recording.
- [ ] Use the [incident examples](INCIDENT_ENGINEERING.md). Compare enabled and disabled checks. Inspect the four states and failed requests. Seek backwards, reset, play, pause, compare again and reopen a saved run. Try invalid sequences and an empty workload.
- [ ] Check Home, both chapters, mission stages, Experiments, Settings and the active lab. Inspect light and dark themes at 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 and 390×844. Check reduced motion, keyboard-only navigation, focus, narrow scrolling and large text. With a screen reader verify state, event and error announcements at rest and during replay.
- [ ] Verify both backends, stop B, observe A while degraded, restart B and observe B. Inspect all three measured phases before validating. Reset and remove only the identified session. Verify disappearance of the project's containers and network.
- [ ] In a disposable VM only, interrupt Docker during start or cleanup, restore it and verify targeted recovery. Check the stale state never appears ready after a failed inspection.

## Environment and scope

The v0.2 baseline at `3df3176` passed two CTest targets, 16 Java tests and 19 Chromium cases with Docker. The v0.3 local review used Debian 13 x86-64, GCC 14.2, CMake 3.31.6, OpenJDK 21.0.13, Maven 3.9.11, Node 24.22.3, npm 11.19.1, Playwright 1.58.2, Chromium 156.0.8078.79, Docker Engine 29.9.2 and Compose 2.40.3. Daemon denial was scoped to a disposable process. Windows, WSL 2, Docker Desktop, macOS, a physical daemon interruption and assistive-technology acceptance require separate verification.
