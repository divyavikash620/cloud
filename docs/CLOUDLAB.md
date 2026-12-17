# CloudLab operator guide

Use a local Docker Engine (28+ recommended for loopback publication) in Linux container mode and Compose v2 with up --wait and ps --format. Tested with Engine 29 and Compose 2.40. The orchestrator explicitly selects the default local context. DOCKER_HOST and custom contexts are not used. Confirm `docker --context default version` reports both client and server and `docker --context default compose version` works as your ordinary user. If either fails, install Docker with the Compose plugin and start the local daemon. The probe cannot predict image registry, disk or port failures.

There is one active project per application. Start and reset can pull the digest-pinned Nginx image. No container is started on page load. Java discovers the random loopback port with Compose. Each Send submits 1–10 sequential GETs with at least one second between batch starts. The latest batch records HTTP status, up to 256 response bytes and elapsed milliseconds measured with a monotonic host clock. This includes connection and proxy overhead. A network error has no HTTP status. Status inspection is a snapshot. Refresh after external changes.

1. **First server** starts one non-root Nginx HTTP endpoint. Expect 200 and backend-a. Stop & remove before switching labs.
2. **Load balancing** exposes only the gateway. It distributes requests over A and B with Nginx default equal-weight round robin. Observe both identities. Stop B and send again. On a connection error or timeout Nginx can try the other upstream, two attempts maximum. One failure can sideline that peer for two seconds. A successful response can hide an upstream failure. Restart B, allow the failure window to expire, then send another batch. If needed, repeat. Backend identity and host latency can differ from simulated assignments and virtual service time.
3. In Into Reality, validate recovery before removing. The server requires both identities during normal operation, A during degradation and then B after recovery. Reset recreates the project and clears that session's evidence. Stop & remove runs project-scoped down. Images remain cached.

## Recovery

A Java restart or crash can leave containers running. Relaunch with the same data path and daemon, open CloudLab, refresh status and remove the interrupted project. A failed start can leave a partial project. Use Stop & remove before changing templates. If metadata is lost, from the repository root:

```bash
docker --context default compose ls -a
docker --context default network ls --filter label=com.docker.compose.project
```

Identify the exact cf-UUID from lab-UUID.json, the last UI or inspected Compose labels. Verify the project, template path and services belong to this session. With PROJECT set to that exact name and TEMPLATE set to first or balance:

```bash
docker --context default compose -p "$PROJECT" -f "labs/$TEMPLATE.yaml" ps -a
docker --context default compose -p "$PROJECT" -f "labs/$TEMPLATE.yaml" down -t 2
```

Do not use global prune. If state was corrupt, move only the corresponding damaged record aside after confirming cleanup.

## Adding a reviewed template

Review the digest, non-root user, resource limits, capabilities, immutable filesystem and published loopback ports. No host mounts, Docker socket, privilege or user interpolation. Validate with docker compose config. Add an ID to Labs.TEMPLATES, define expected services and the endpoint in the worker, restrict permitted transitions, add the matching frontend description and implement opt-in lifecycle, negative and cleanup tests. Never accept a template path from a client.
