# CloudLab operator guide

Use a local Docker Engine (28+ recommended for loopback publication) in Linux container mode and Compose 2.20 or newer. Tested with Engine 29 and Compose 2.40. The orchestrator explicitly selects the default local context. DOCKER_HOST and custom contexts are not used. Confirm `docker --context default version` reports both client and server and `docker --context default compose version` works as your ordinary user. If either fails, install Docker with the Compose plugin and start the local daemon. The probe cannot predict image registry, disk or port failures.

There is one active project per application. Start and reset can pull the digest-pinned Nginx image. No container is started on page load. Java discovers the random loopback port with Compose. Each Send submits 1–10 sequential GETs with at least one second between batch starts. The latest batch records HTTP status, up to 256 response bytes and elapsed milliseconds measured with a monotonic host clock. This includes connection and proxy overhead. A network error has no HTTP status.

## Understanding status

The API checks the expected Compose services, their running states and TCP connectivity to the published loopback port before reporting READY. DEGRADED describes the balance lab with B exited and both A and the gateway running. The TCP check avoids inserting an extra request into the Nginx rotation. Use **Send requests** to confirm HTTP behavior.

The visible CloudLab page polls operations about every 750 ms and inspects active sessions about every four seconds, plus command time. It rechecks on returning to a tab. The displayed time marks the last successful observation. Docker can change between checks. A lost poll clears the old status. **Refresh session** retrieves the current operation after a connection failure. **Refresh status** runs a new inspection after an error or restart.

## Exercises

1. **First server** starts one non-root Nginx HTTP endpoint. Expect 200 and backend-a. Stop & remove before switching labs.
2. **Load balancing** exposes only the gateway. It distributes requests over A and B with Nginx default equal-weight round robin. Observe both identities. Stop B and send again. On a connection error or timeout Nginx can try the other upstream, two attempts maximum. One failure can sideline that peer for two seconds. A successful response can hide an upstream failure. Restart B, allow the failure window to expire, then send another batch. If needed, repeat. Backend identity and host latency can differ from simulated assignments and virtual service time.
3. In Into Reality, validate recovery before removing. The server requires both identities during normal operation, A during degradation and then B after recovery. Reset recreates the project and clears that session's evidence. Stop & remove runs project-scoped down and checks for leftover containers and networks by project label. Repeating removal while it runs or after it succeeds in the same session is safe. Images remain cached.

## Recovery

| Symptom | Recovery |
| --- | --- |
| CLI missing, permission denied or daemon unreachable | Check `docker --context default version` as your login user. Start Docker Desktop or Engine. In WSL, verify integration for the current Ubuntu distribution. Reopen the shell after permission changes. Avoid making the socket world-writable. |
| Wrong container mode or old Compose | Switch to Linux containers and update the Docker Compose plugin. Verify `docker --context default compose version --short`. Recheck Docker in CloudLab. |
| Failed pull, timeout or partial project | Check registry access, disk space and the daemon. A timed-out command may leave resources behind. Inspect the project and retry removal before switching templates. Start and reset allow up to 90 seconds for Compose up. |
| ERROR after a container stopped externally | Refresh status to inspect the same project. Reset to recreate missing services, or stop and remove the project. |
| Java restarted during a lab | Relaunch with the same data directory, checkout and daemon. Reload the page for a new API token. The stored project opens as INTERRUPTED. Refresh status to reconnect, reset to start over or remove the project. |
| Cleanup failed | Restore Docker and local storage access, recheck the session and retry Stop & remove. Check project labels manually if the problem persists. |

New session files store only the UUID and template. A restart discards samples and unfinished recovery evidence. Repeat the practical steps to validate an unfinished challenge. Completed campaign progress is stored separately.

### Manual cleanup

If metadata is lost, corrupt or ambiguous, stop CloudForge and back up the data directory. Inspect local projects from the repository root.

```bash
docker --context default compose ls -a
docker --context default network ls --filter label=com.docker.compose.project
```

Identify the exact cf-UUID from lab-UUID.json, the last UI or inspected Compose labels. Verify the project, template path and services belong to this session. With PROJECT set to that exact name and TEMPLATE set to first or balance, inspect the listed services before running down.

```bash
docker --context default compose -p "$PROJECT" -f "labs/$TEMPLATE.yaml" ps -a
docker --context default compose -p "$PROJECT" -f "labs/$TEMPLATE.yaml" down -t 2
docker --context default ps -a --filter "label=com.docker.compose.project=$PROJECT"
docker --context default network ls --filter "label=com.docker.compose.project=$PROJECT"
```

Do not use global prune. If state was corrupt, move only the corresponding damaged record aside after confirming cleanup.

## Adding a reviewed template

Review the digest, non-root user, resource limits, capabilities, immutable filesystem and published loopback ports. No host mounts, Docker socket, privilege or user interpolation. Validate with docker compose config. Add an ID to Labs.TEMPLATES, define expected services and the endpoint in the worker, restrict permitted transitions, add the matching frontend description and implement opt-in lifecycle, negative and cleanup tests. Never accept a template path from a client.

## Incident investigation

Choose Load balancing and start it explicitly. When READY, send six requests. Expand each phase in the recovery checklist to inspect the latest measured batch and cumulative response counts.

1. **Baseline** requires HTTP 200 with both backend-a and backend-b, across one or more batches.
2. **Degraded** starts after the worker verifies the stop of B. Send again. Obtain HTTP 200 from A while B remains stopped. The state is inspected on both sides of the batch.
3. **Recovery** starts after the worker verifies B's restart. Allow the passive failure window to expire. Send until B responds with 200.

The lab uses passive Nginx upstream handling. A successful 200 via A may hide an upstream error. We do not instrument the number of attempts. There are no periodic active probes like those in the simulator. The simulator makes no retries. Keep the clocks and outcomes separate.

Each phase retains aggregate counts plus its latest batch of at most ten samples in Java memory. Status 0 means transport failure. Non-200 statuses and unrecognized HTTP 200 bodies are counted separately. Only verified successful operations advance the investigation. An early restart requires a new baseline. A detected external change or failed inspection invalidates the sequence. A restart of Java restores only identity. Reinspect the containers and repeat the exercise. Browser reload alone retrieves the in-memory evidence again.

Into Reality and The Production Incident can share the same complete live session. For the latter, also submit a qualifying saved simulation. Validate before removal. Stop & remove verifies that the exact project's containers and network are gone.
