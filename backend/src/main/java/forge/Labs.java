package forge;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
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
      error = "";
    public boolean sawA, sawB, failedOver, recovered, stopped;
    public List<Docker.Sample> samples = new ArrayList<>();
  }

  private final Docker docker;
  private final Store store;
  private final ObjectMapper json;
  private Session current;
  private boolean busy;
  private long lastSend;

  Labs(Docker docker, Store store, ObjectMapper json) {
    this.docker = docker;
    this.store = store;
    this.json = json;
  }

  // Lazy recovery keeps unavailable Docker and damaged lab files off the simulation path.
  private synchronized Session current() throws IOException {
    if (current == null) {
      for (String key : store.keys("lab-")) {
        var saved = json.treeToValue(store.read(key), Session.class);
        if (
          !key.equals("lab-" + saved.id) || !TEMPLATES.contains(saved.lab)
        ) throw new Failure(500, "Invalid session metadata");
        saved.state = "INTERRUPTED";
        saved.containers = "Refresh status or remove this project";
        current = saved;
        break;
      }
    }
    return current;
  }

  @GetMapping("/labs")
  Object list() throws IOException {
    var response = json.createObjectNode();
    response.set("templates", json.valueToTree(TEMPLATES));
    response.set("session", json.valueToTree(current()));
    return response;
  }

  @GetMapping("/lab-sessions/{id}")
  synchronized Session get(@PathVariable String id) throws IOException {
    var s = current();
    if (s == null || !s.id.equals(id)) throw new Failure(
      404,
      "Session not found"
    );
    return s;
  }

  @PostMapping("/labs/{lab}/start")
  @ResponseStatus(HttpStatus.ACCEPTED)
  synchronized Session start(@PathVariable String lab) throws IOException {
    if (!TEMPLATES.contains(lab)) throw new Failure(404, "Unknown laboratory");
    if (current() != null && !current.state.equals("REMOVED")) {
      if (current.lab.equals(lab)) return current;
      throw new Failure(409, "Remove the active project first");
    }
    Session s = new Session();
    s.lab = lab;
    s.id = UUID.randomUUID().toString();
    return schedule(s, "start", 0);
  }

  record Action(String action, int count) {}

  static void validate(Session s, Action input) {
    if (
      input.action() == null ||
      !Set.of("status", "reset", "send", "stop-b", "start-b").contains(
        input.action()
      )
    ) throw new Failure(400, "Unsupported lab action");
    if (
      input.action().equals("send") && (input.count() < 1 || input.count() > 10)
    ) throw new Failure(400, "Send 1..10 requests");
    if (
      input.action().endsWith("-b") && !s.lab.equals("balance")
    ) throw new Failure(400, "No backend B");
    if (
      !Set.of("reset", "status").contains(input.action()) &&
      !Set.of("READY", "DEGRADED").contains(s.state)
    ) throw new Failure(409, "Refresh status or reset first");
    if (
      (input.action().equals("stop-b") && s.stopped) ||
      (input.action().equals("start-b") && !s.stopped)
    ) throw new Failure(409, "Invalid backend transition");
  }

  @PostMapping("/lab-sessions/{id}/actions")
  @ResponseStatus(HttpStatus.ACCEPTED)
  synchronized Session action(
    @PathVariable String id,
    @RequestBody Action input
  ) throws IOException {
    var s = get(id);
    validate(s, input);
    return schedule(s, input.action(), input.count());
  }

  @DeleteMapping("/lab-sessions/{id}")
  @ResponseStatus(HttpStatus.ACCEPTED)
  synchronized Session delete(@PathVariable String id) throws IOException {
    var s = get(id);
    if (s.state.equals("REMOVED") || s.state.equals("REMOVING")) return s;
    return schedule(s, "remove", 0);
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
    var snapshot = json.convertValue(s, Session.class);
    snapshot.error = "";
    snapshot.state = switch (action) {
      case "start" -> "STARTING";
      case "remove" -> "REMOVING";
      default -> "WORKING";
    };
    store.write("lab-" + s.id, json.valueToTree(snapshot));
    current = snapshot;
    busy = true;
    Thread.startVirtualThread(() ->
      work(json.convertValue(snapshot, Session.class), action, count)
    );
    return snapshot;
  }

  private void work(Session s, String action, int count) {
    try {
      String problem = docker.problem();
      if (!problem.isEmpty()) throw new Failure(503, problem);
      if (action.equals("remove") || action.equals("reset")) docker.compose(
        s,
        "down",
        "-t",
        "2"
      );
      if (action.equals("remove")) {
        s.state = "REMOVED";
        s.containers = "";
      } else {
        switch (action) {
          case "reset", "start" -> {
            s.samples.clear();
            s.sawA = s.sawB = s.failedOver = s.recovered = s.stopped = false;
            docker.compose(s, "up", "-d", "--wait", "--wait-timeout", "20");
          }
          case "stop-b" -> docker.compose(s, "stop", "-t", "2", "b");
          case "start-b" -> docker.compose(s, "start", "b");
          case "send" -> send(s, count);
          case "status" -> {
          }
          default -> throw new Failure(400, "Invalid operation");
        }
        s.containers = docker.compose(
          s,
          "ps",
          "-a",
          "--format",
          "{{.Service}} {{.State}}"
        );
        Set<String> states = new HashSet<>(s.containers.lines().toList());
        boolean balance = s.lab.equals("balance");
        s.stopped = balance && states.contains("b exited");
        if (
          !states.contains("a running") ||
          (balance &&
            (!states.contains("gateway running") ||
              (!states.contains("b running") && !s.stopped)))
        ) throw new Failure(
          502,
          "Expected containers missing or stopped. Reset the project."
        );
        s.state = s.stopped ? "DEGRADED" : "READY";
      }
    } catch (Exception e) {
      s.state = "ERROR";
      s.error = e.getMessage();
      s.containers = "Status unknown";
    }
    synchronized (this) {
      try {
        if (s.state.equals("REMOVED")) store.remove("lab-" + s.id);
        else {
          var metadata =
            (com.fasterxml.jackson.databind.node.ObjectNode) json.valueToTree(
              s
            );
          metadata.remove("error");
          store.write("lab-" + s.id, metadata);
        }
      } catch (Exception e) {
        s.state = "ERROR";
        s.error = "Could not save session. Check storage and retry cleanup.";
      }
      current = s;
      busy = false;
    }
  }

  private void send(Session s, int count) {
    String address = docker.compose(
      s,
      "port",
      s.lab.equals("first") ? "a" : "gateway",
      "8080"
    );
    s.samples.clear();
    for (int i = 0; i < count; i++) {
      var r = docker.request(address);
      s.samples.add(r);
      if (r.status() != 200) continue;
      if (!s.stopped) {
        if (r.body().equals("backend-a")) s.sawA = true;
        if (r.body().equals("backend-b")) {
          s.sawB = true;
          if (s.failedOver) s.recovered = true;
        }
      } else if (
        s.sawA && s.sawB && r.body().equals("backend-a")
      ) s.failedOver = true;
    }
  }
}
