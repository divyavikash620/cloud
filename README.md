# CloudForge 0.2

A local learning workspace for request queues and load balancing. Compare two routing algorithms on the same traffic, replay the native event trace, then stop and recover a real Nginx upstream. No accounts, database or cloud credentials.

## Find your way around

Home opens at `http://127.0.0.1:8080/`. Choose **Start learning** to inspect the Academy path, or **Open playground** to go straight to the native simulator. The illustrations on Home and in lessons are conceptual. Playground uses engine events. CloudLab runs local containers only after you explicitly start a lab.

| Workspace | What to try |
| --- | --- |
| Academy | Pick a mission, read the lesson and make a prediction. Experiment, then submit a real run in Challenge. Only backend validation unlocks the next mission. |
| Playground | Change a draft, run or compare, then select a component. The timeline shows virtual time. The dock switches between final metrics, trace and requests. |
| CloudLab | Check Docker, start a reviewed project and inspect individual HTTP responses. Use **Stop & remove** when finished. |
| Experiments | Select a saved run, compare it with another, or restore its complete configuration and replay. |
| Settings | Choose light, dark or system appearance, motion, sidebar and default speed. Refresh diagnostics or reset progress here. |

See [product design](docs/PRODUCT_DESIGN.md) for screen behavior and visual conventions.

## What changed in v0.2

- C++ validates workloads and checks queue and timing invariants. Java verifies the trace and recomputes metrics before saving or restoring an experiment.
- Replay supports forward and backward seeking, event selection, reset, playback speed, zoom and fullscreen. The responsive workspace includes light and dark themes and keyboard controls.
- Experiments keeps 20 local records. A damaged file produces a warning while other runs remain available. Valid v0.1 traces are still readable.
- CloudLab checks the actual containers and loopback port, shows the last check time, handles interrupted sessions and verifies project cleanup. Docker is optional for the simulator and first five challenges.

## Run locally

Use a trusted checkout on a single-user machine. Install a C++20 compiler, Make, CMake 3.22+, JDK 21, Maven (3.9 recommended), Node 22.12+ or 24 and npm. The first build requires network access to fetch a checksum-pinned nlohmann/json 3.12.0 header, Maven dependencies and locked npm packages.

### Windows with WSL 2 and Ubuntu 24.04

In an administrator PowerShell window on a new installation, run the following. Restart Windows if prompted and finish Ubuntu's first launch. For an existing Ubuntu installation, check its name and version with the last command.

```powershell
wsl --install -d Ubuntu-24.04
wsl --update
wsl --list --verbose
```

The Ubuntu entry should show version 2. To convert a version 1 installation, run `wsl --set-version Ubuntu-24.04 2` using the exact distribution name. Keep the checkout under your Linux home directory for file permissions and build speed. Run the remaining commands inside Ubuntu. These setup steps also apply to native Ubuntu 24.04.

```bash
sudo apt-get update
sudo apt-get install -y git ca-certificates curl build-essential cmake openjdk-21-jdk maven
# Skip cloning nvm if it is already installed.
export NVM_DIR="$HOME/.nvm"
git clone --depth 1 --branch v0.40.3 https://github.com/nvm-sh/nvm.git "$NVM_DIR"
source "$NVM_DIR/nvm.sh"
nvm install 24
nvm use 24
java -version
mvn -version
node --version
```

Verify that Maven reports Java 21. In new shells run `source "$HOME/.nvm/nvm.sh"` before using Node, or add that line to your shell profile.

For labs, start Docker Desktop on Windows, select the WSL 2 backend and Linux containers, then enable your Ubuntu distribution under **Settings → Resources → WSL integration**. Apply the changes and reopen Ubuntu. Verify both commands as your ordinary Linux user.

```bash
docker --context default version --format '{{.Server.Os}} {{.Server.Version}}'
docker --context default compose version --short
```

Expect `linux` and a server version, plus Compose 2.20 or newer. See [CloudLab troubleshooting](docs/CLOUDLAB.md) if either command fails.

### Build and start

From the root of the checkout containing v0.2, run the following. Build the UI before starting Spring so it finds the welcome page.

```bash
bash scripts/build.sh
bash scripts/start.sh
```

Open **http://127.0.0.1:8080/** in your browser. Use **Stop & remove** for any active lab before stopping Java with Ctrl+C. To develop the frontend, run `cd frontend && npm run dev` in another terminal and refresh after each rebuild. The browser and API use the same origin. On Windows with WSL mirrored networking, keep the same loopback URL. Check `curl -fsS http://127.0.0.1:8080/ -o /dev/null` in Ubuntu if the browser cannot connect. Keep the server bound to loopback.

Upgrading from the previous v0.2 interface requires rebuilding the frontend and refreshing the browser. Saved runs and progress use the existing data directory. No database migration or separate web server is required.

### Individual builds

```bash
bash scripts/native.sh
engine/build/cloudforge < scenarios/unequal.json
(cd frontend && npm ci && npm run build)
(cd backend && TEST_NATIVE=1 mvn package)
```

Without TEST_NATIVE the Java suite can run independently. Backend commands must run in backend/ because file and executable defaults are relative. Set CLOUDFORGE_DATA to an absolute writable directory to override backend/.cloudforge. Use a fresh directory for integration tests. To run without Docker probes, from backend/ run `java -Dcloudforge.disableDocker=true -jar target/cloudforge-0.2.0.jar`.

### Recovery tips

| Symptom | What to check |
| --- | --- |
| Engine offline or invalid response | Rebuild with `bash scripts/native.sh`. If set, `CLOUDFORGE_ENGINE` must point to an executable v0.2.0 CLI. Restart Java and reload. |
| Missing UI or rejected local request | Build from the repository root, start with the script and reload the loopback URL after any Java restart. Port 8080 must be free. |
| Request timed out | Check the Spring log and refresh Experiments or CloudLab before retrying. An operation may finish after the browser stops waiting. |
| Skipped experiment or corrupt progress | Stop Java and back up the data directory. Restore the affected JSON file or move it aside. Resetting progress clears completed levels. Follow the [lab recovery guide](docs/CLOUDLAB.md) before changing any lab records. |
| Storage error | Check directory ownership, free space and atomic rename support. Use a local filesystem and a separate data directory for each process. |

### First experiment

1. Playground loads a native sample without saving it. Under Unequal machines choose Compare. With 24 arrivals the slower server rejects three under round robin. Smooth weighted routing finishes all 24.
2. Select either comparison row. Reset playback, step through a routed request and inspect the server queue. Select an event to seek. Editing the draft leaves the recording intact until you run again. Run metrics describe the full experiment. The canvas follows the playhead. Experiments restores saved inputs and results.
3. Academy guides you through Cloud Fundamentals. Use Challenge to validate each run. The last level requires real Docker. See [lab requirements and recovery](docs/CLOUDLAB.md) before starting it.

## Repository guide

| Path | Purpose |
| --- | --- |
| engine/ | C++ library, CLI and CTest |
| backend/ | Java 21 local API, persistence, challenge validation and supervised processes |
| frontend/ | React, TypeScript, Vite, SVG replay and Chromium tests |
| campaigns/ · scenarios/ | Editable learning definitions and sample inputs |
| contracts/ · docs/ | [Wire format](contracts/README.md), [architecture](docs/ARCHITECTURE.md), [engine](docs/ENGINE.md), [model](docs/SIMULATION_MODEL.md), [API](docs/API.md), [security](docs/SECURITY.md) |
| labs/ | Two fixed Compose projects |
| scripts/ · .github/workflows/ | Builds, launch, [tests](docs/TESTING.md) and CI |

See the [roadmap](docs/ROADMAP.md) for limits and next steps. Do not expose this service publicly.
