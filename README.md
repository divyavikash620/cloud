# CloudForge 0.1

A local learning workspace for request queues and load balancing. Compare two routing algorithms on the same traffic, replay the native event trace, then stop and recover a real Nginx upstream. No accounts, database or cloud credentials.

## Run locally

Use a trusted checkout on a single-user machine. Requires a C++20 compiler, Make, CMake 3.22+, a JDK 21, Maven 3.9+, Node 22.12+ or 24 and npm. The first build downloads a checksum-pinned nlohmann/json 3.12.0 header, Maven dependencies and locked npm packages. Docker is optional until the practical checkpoint.

On Ubuntu 24.04, install build tools with `sudo apt-get update && sudo apt-get install -y build-essential cmake openjdk-21-jdk maven curl`. Install Node 24 with npm from nodejs.org or your Node version manager. From the repository root:

```bash
bash scripts/build.sh
bash scripts/start.sh
```

Open **http://127.0.0.1:8080/** locally. Stop with Ctrl+C after removing any labs. Build the UI before starting Spring so it finds the welcome page. Use `cd frontend && npm run dev` in another terminal to rebuild on edits, then refresh. The browser and API use the same origin.

On Windows use WSL2 with Ubuntu 24.04 and the same commands. Keep the checkout in the Linux filesystem. For the optional labs, enable Docker Desktop's WSL integration and verify the default socket from inside WSL. Native multi-config CMake builds can use a different executable path. Set CLOUDFORGE_ENGINE to its absolute path. Linux is the tested platform.

### Individual builds

```bash
bash scripts/native.sh
engine/build/cloudforge < scenarios/unequal.json
(cd frontend && npm ci && npm run build)
(cd backend && TEST_NATIVE=1 mvn package)
```

Without TEST_NATIVE the Java suite can run independently. Backend commands must run in backend/ because file and executable defaults are relative. Set CLOUDFORGE_DATA to an absolute writable directory to override backend/.cloudforge. Use a fresh directory for integration tests. To run without Docker probes, from backend/ run `java -Dcloudforge.disableDocker=true -jar target/cloudforge-0.1.0.jar`.

### First experiment

1. Playground loads a native sample without saving it. Under Unequal machines choose Compare. With 24 arrivals the slower server rejects three under round robin. Smooth weighted routing finishes all 24.
2. Select either comparison row. Reset playback, step through a routed request and inspect the server queue. Run metrics describe the full experiment. The canvas follows the playhead. History restores saved inputs and results.
3. Campaigns guides you through Cloud Fundamentals. Validate each run. The last level requires real Docker. See [lab requirements and recovery](docs/CLOUDLAB.md) before starting it.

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
