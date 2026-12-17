# CloudForge v0.2

## Workspace redesign

Home, Academy, five-stage missions, Playground, CloudLab, Experiments and Settings use one responsive shell. See [design decisions](PRODUCT_DESIGN.md) and [browser coverage](TESTING.md).

## Reliability changes

- Native scenario parsing and library checks reject invalid input. Fixed-seed tests compare both policies against an independent finish-time model. The API verifies event transitions and metric conservation.
- The workspace separates the draft, replay and final metrics. History skips broken experiments and explains missing selections. Corrupt progress can be reset independently.
- CloudLab checks local Docker capabilities, verifies current container state and the published port, and records only the identity needed for recovery. Removal checks for leftover project resources.
- The [test guide](TESTING.md) covers the native engine, Java service and browser with optional real Docker. The [operator guide](CLOUDLAB.md) describes recovery.

## Known limits

- One fixed topology, 1–6 workers, 500 requests and 2500 events. Each worker serves one request at a time. The simulator has no networking, failures or concurrent service within a worker.
- The event list shows up to 100 applied and 50 upcoming events. Seek to inspect a different range. The full bounded trace stays available. Simulated metrics cannot predict real HTTP timing.
- Each comparison consumes two of the 20 local history slots. Skipped records still count toward retention. There is no automatic backup or power-loss guarantee. Use one application process per data directory.
- Labs support one project at a time on the local default Docker endpoint. Status can change between inspections. Port reachability cannot guarantee a successful HTTP response. Slow image pulls, daemon restarts or lost metadata may require manual cleanup.
- Challenge validation checks saved outcomes. The trusted local owner can edit these files. CloudForge is for single-user learning on loopback.
- Local verification used Linux x86-64, JDK 21, Node 24, Chromium and Docker with Compose. Windows with Docker Desktop, macOS and hosted CI still need direct verification.
- The active mission and drafts persist during in-app navigation only. Browser reload resets predictions, playback and unsaved work. Use Experiments to reopen recorded runs.
- Compact layouts use internal scroll and zoom for dense topologies. Extremely long IDs may wrap. Screen-reader behavior and high-zoom usability need direct user testing.

## Recommended v0.3 milestone

Make release verification repeatable across Linux and WSL 2. Run the documented setup on a clean Ubuntu distribution with Docker Desktop and repeat the same acceptance suite on Linux CI. Exercise abrupt Java termination, daemon loss during start and cleanup, and recovery with an unrelated Compose project present. Record environment versions, failures and resource checks. Finish with keyboard and screen-reader review of the simulator and recovery messages.
