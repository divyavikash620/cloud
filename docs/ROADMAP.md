# CloudForge 0.3.0 · release notes

## Incident Engineering

The local C++ engine now supports two scenario schemas. Version 2 adds physical changes, active health probes, load-balancer eligibility and least outstanding requests. Java independently audits both schemas, including recomputed routing and metrics. History can contain older version 1 recordings alongside new incidents. The HTTP API and storage envelope remain version 1.

The existing workspace adds four physical and routing states, an incident timeline, failure inspection, comparable run inputs and six Infrastructure Reliability missions. The capstone joins a saved trace to a verified Nginx recovery exercise. Settings shows the packaged frontend revision and runtime versions. Start with the [walkthrough](INCIDENT_ENGINEERING.md) or [verification guide](TESTING.md).

## Known limits

- One fixed topology, 1–6 workers, one active request per worker and up to 500 arrivals. Waiting capacity excludes the active request. Version 1 permits 2,500 events. Version 2 permits 5,000 events, 24 changes and 200 probe rounds. Service is deterministic. There are no request retries, network delays or probe costs in the simulator.
- Event inspection shows a window around the playhead. Seeking reconstructs the prefix of the bounded trace. A browser refresh discards drafts, predictions and play position. Reopen saved recordings from Experiments. Very dense topologies or long IDs may require scrolling or zooming.
- Each comparison saves two separate runs. The first can survive a failed second submission. History retains 20 managed records including damaged files. No automatic backup, multi-writer safety or power-loss guarantee. Challenge progress is local educational state.
- Labs allow one project at a time on the default local Docker endpoint. External changes between checks can go unobserved. Port reachability cannot guarantee HTTP success. Nginx retries can hide individual upstream attempts. Measurements stay in memory. After a Java restart repeat the investigation. Lost metadata or daemon failures may require [manual cleanup](CLOUDLAB.md).
- The supported trust boundary is a single local user. Never publish the API or Docker access. Linux verification cannot establish Docker Desktop behavior. See [acceptance coverage](TESTING.md).

## Recommended next milestone

Focus on repeatable release acceptance. Run the documented workflow on a clean WSL 2 distribution with Docker Desktop. In a disposable VM, interrupt the daemon during project creation and removal, then reconcile only verified resources. Exercise the timeline and recovery prompts with a screen reader and high zoom. Record the versions, timing and cleanup evidence for each platform before broadening the simulator.
