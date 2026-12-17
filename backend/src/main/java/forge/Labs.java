package forge;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Labs {

  static final Set<String> TEMPLATES = Set.of("first", "balance");

  static class Session {

    public String id,
      lab,
      state = "NEW",
      containers = "",
      error = "",
      operation = "";
    public boolean sawA, sawB, failedOver, recovered, stopped;
    public long checkedAt;
    public LabEvidence evidence = new LabEvidence();

    void clearEvidence() {
      evidence = new LabEvidence();
      samples.clear();
      syncEvidence();
    }

    void syncEvidence() {
      sawA = evidence.baseline.a > 0;
      sawB = evidence.baseline.b > 0;
      failedOver = evidence.failedOver();
      recovered = evidence.complete();
    }

    public List<Docker.Sample> samples = new ArrayList<>();

    boolean live() {
      return "READY".equals(state) || "DEGRADED".equals(state);
    }

    void fail(String message) {
      clearEvidence();
      state = "ERROR";
      error = message;
      containers = "";
      checkedAt = 0;
      operation = "";
    }
  }

  private final Docker docker;
  private final Store store;
  private final ObjectMapper json;
  // Published sessions are snapshots. Only the worker mutates its private copy.
  private Session current;
  private boolean busy;
  private long lastSend;

  Labs(Docker docker, Store store, ObjectMapper json) {
    this.docker = docker;
    this.store = store;
    this.json = json;
  }

  private synchronized Session current() throws IOException {
    if (current != null) return current;
    var keys = store.keys("lab-");
    if (keys.isEmpty()) return null;
    if (keys.size() != 1) throw new Failure(
      409,
      "Multiple lab records found. Review Compose labels and follow docs/CLOUDLAB.md before starting another lab."
    );
    String key = keys.getFirst();
    var data = store.read(key);
    String id = data.path("id").asText(""),
      lab = data.path("lab").asText("");
    if (
      !id.matches("[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}") ||
      !key.equals("lab-" + id) ||
      !TEMPLATES.contains(lab)
    ) throw new Failure(
      500,
      "Invalid session identity. Follow docs/CLOUDLAB.md to verify and remove the orphaned project."
    );
    // Trust only the project identity after a restart. Old status, samples
    // and unfinished challenge evidence can describe a different container.
    Session saved = new Session();
    saved.id = id;
    saved.lab = lab;
    saved.state = "INTERRUPTED";
    current = saved;
    return saved;
  }

  private Session requireSession(String id) throws IOException {
    var s = current();
    if (s == null || !s.id.equals(id)) throw new Failure(
      404,
      "Session not found. Refresh CloudLab."
    );
    return s;
  }

  @GetMapping("/labs")
  Object list() throws IOException {
    var response = json.createObjectNode();
    response.set("templates", json.valueToTree(TEMPLATES));
    response.set("session", json.valueToTree(verified(current())));
    return response;
  }

  @GetMapping("/lab-sessions/{id}")
  Session get(@PathVariable String id) throws IOException {
    return verified(requireSession(id));
  }

  // Never hold the lifecycle lock across a Docker call. A concurrent action
  // supersedes this inspection, even if the inspection finishes later.
  private Session verified(Session previous) {
    if (previous == null || !previous.live()) return previous;
    var s = copy(previous);
    try {
      inspect(s);
      if (s.stopped != previous.stopped) s.fail(
        "Backend state changed outside CloudLab. Refresh status before continuing."
      );
    } catch (Failure ex) {
      s.fail(ex.getMessage());
    }
    synchronized (this) {
      if (current == previous) current = s;
      return current;
    }
  }

  @PostMapping("/labs/{lab}/start")
  @ResponseStatus(HttpStatus.ACCEPTED)
  synchronized Session start(@PathVariable String lab) throws IOException {
    if (!TEMPLATES.contains(lab)) throw new Failure(404, "Unknown laboratory");
    if (current() != null && !current.state.equals("REMOVED")) {
      if (
        current.lab.equals(lab) && current.state.equals("STARTING")
      ) return current;
      throw new Failure(
        409,
        "A project already exists. Refresh CloudLab to inspect, reset or remove it."
      );
    }
    Session s = new Session();
    s.lab = lab;
    s.id = UUID.randomUUID().toString();
    return schedule(s, "start", 0);
  }

  record Action(String action, int count) {}

  static void validate(Session s, Action input) {
    String name = input.action();
    if (
      name == null ||
      !Set.of("status", "reset", "send", "stop-b", "start-b").contains(name)
    ) throw new Failure(400, "Unsupported lab action");
    if (
      name.equals("send")
        ? (input.count() < 1 || input.count() > 10)
        : input.count() != 0
    ) throw new Failure(400, "Only send accepts a count of 1–10 requests.");
    if (name.endsWith("-b") && !s.lab.equals("balance")) throw new Failure(
      400,
      "No backend B"
    );
    if (
      !Set.of("reset", "status").contains(name) && !s.live()
    ) throw new Failure(409, "Refresh status or reset first");
    if (
      (name.equals("stop-b") && s.stopped) ||
      (name.equals("start-b") && !s.stopped)
    ) throw new Failure(409, "Invalid backend transition. Refresh status.");
  }

  @PostMapping("/lab-sessions/{id}/actions")
  @ResponseStatus(HttpStatus.ACCEPTED)
  synchronized Session action(
    @PathVariable String id,
    @RequestBody Action input
  ) throws IOException {
    var s = requireSession(id);
    validate(s, input);
    return schedule(s, input.action(), input.count());
  }

  @DeleteMapping("/lab-sessions/{id}")
  @ResponseStatus(HttpStatus.ACCEPTED)
  synchronized Session delete(@PathVariable String id) throws IOException {
    var s = requireSession(id);
    if (s.state.equals("REMOVED") || s.state.equals("REMOVING")) return s;
    return schedule(s, "remove", 0);
  }

  private Session copy(Session session) {
    return json.convertValue(session, Session.class);
  }

  private Session schedule(Session s, String action, int count)
    throws IOException {
    if (busy || s.state.equals("REMOVED")) throw new Failure(
      409,
      "Lab session busy or closed"
    );
    if (action.equals("send")) {
      long now = System.nanoTime();
      if (lastSend != 0 && now - lastSend < 1_000_000_000L) throw new Failure(
        429,
        "Wait one second between batches"
      );
      lastSend = now;
    }
    var snapshot = copy(s);
    snapshot.error = "";
    snapshot.operation = action;
    snapshot.containers = "";
    snapshot.checkedAt = 0;
    snapshot.state = switch (action) {
      case "start" -> "STARTING";
      case "remove" -> "REMOVING";
      default -> "WORKING";
    };
    if (
      action.equals("reset") || action.equals("send")
    ) snapshot.samples.clear();
    if (action.equals("reset")) {
      snapshot.clearEvidence();
      snapshot.stopped = false;
    }
    var worker = copy(snapshot);
    // Keep only the recovery identity. Write it before any Docker side effects.
    store.write(
      "lab-" + s.id,
      json.createObjectNode().put("id", s.id).put("lab", s.lab)
    );
    current = snapshot;
    busy = true;
    Thread.startVirtualThread(() -> work(worker, action, count));
    return snapshot;
  }

  private String inspect(Session s) {
    String text = docker.compose(
      s,
      "ps",
      "-a",
      "--format",
      "{{.Service}} {{.State}}"
    );
    var states = text.lines().toList();
    boolean balance = s.lab.equals("balance");
    boolean stopped = balance && states.contains("b exited");
    if (
      states.size() != (balance ? 3 : 1) ||
      !states.contains("a running") ||
      (balance &&
        (!states.contains("gateway running") ||
          (!states.contains("b running") && !stopped)))
    ) throw new Failure(
      502,
      "Expected lab containers missing, paused or stopped. Reset the project or remove it."
    );
    String address = docker.endpoint(s);
    s.containers = text;
    s.stopped = stopped;
    s.state = stopped ? "DEGRADED" : "READY";
    s.checkedAt = System.currentTimeMillis();
    return address;
  }

  private void work(Session s, String action, int count) {
    try {
      String problem = docker.problem();
      if (!problem.isEmpty()) throw new Failure(503, problem);
      if (action.equals("remove") || action.equals("reset")) {
        docker.compose(s, "down", "-t", "2");
        docker.verifyRemoval(s);
      }
      switch (action) {
        case "remove" -> {
          s.state = "REMOVED";
          s.clearEvidence();
        }
        case "start", "reset" -> {
          docker.compose(s, "up", "-d", "--wait", "--wait-timeout", "20");
          inspect(s);
          if (s.stopped) throw new Failure(
            502,
            "Backend B failed to start. Reset or remove the project."
          );
        }
        case "status" -> {
          boolean before = s.stopped;
          inspect(s);
          if (before != s.stopped) s.clearEvidence();
        }
        case "send", "stop-b", "start-b" -> {
          boolean wasStopped = s.stopped;
          String address = inspect(s);
          if (s.stopped != wasStopped) throw new Failure(
            409,
            "Backend state changed. Refresh status before proceeding."
          );
          if (action.equals("send")) {
            for (int i = 0; i < count; i++) s.samples.add(
              docker.request(address)
            );
            inspect(s);
            if (s.stopped != wasStopped) throw new Failure(
              409,
              "Backend state changed during the batch. Refresh status and retry."
            );
            if (s.evidence.repeat && !s.stopped) s.evidence = new LabEvidence();
            s.evidence.observe(s.stopped, s.samples);
            s.syncEvidence();
          } else {
            boolean stop = action.equals("stop-b");
            if (stop) docker.compose(s, "stop", "-t", "2", "b");
            else docker.compose(s, "start", "b");
            inspect(s);
            if (s.stopped != stop) throw new Failure(
              502,
              "Backend B did not reach the requested state. Refresh status."
            );
            if (stop) {
              if (s.evidence.restartAt > 0) s.clearEvidence();
              s.evidence.stopped(s.checkedAt);
            } else s.evidence.restarted(s.checkedAt);
            s.samples.clear();
            s.syncEvidence();
          }
        }
        default -> throw new Failure(400, "Invalid operation");
      }
    } catch (Exception ex) {
      s.fail(
        ex instanceof Failure
          ? ex.getMessage()
          : "Lab operation failed. Check Docker and refresh status."
      );
    } finally {
      publish(s);
    }
  }

  private synchronized void publish(Session s) {
    s.operation = "";
    try {
      if (s.state.equals("REMOVED")) store.remove("lab-" + s.id);
    } catch (Exception ex) {
      s.fail(
        "Project removed but its local record remains. Check storage and retry cleanup."
      );
    } finally {
      current = s;
      busy = false;
    }
  }
}
