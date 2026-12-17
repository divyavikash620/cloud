package forge;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import java.util.*;
import java.util.regex.Pattern;

/** Verify recorded transitions and metrics. Consume one exact transition at a time, independently of the native heap. */
final class TraceAudit {

  private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,24}");

  private static boolean integer(JsonNode n, int low, int high) {
    return n.isInt() && n.intValue() >= low && n.intValue() <= high;
  }

  static void validate(JsonNode s) {
    if (
      !s.isObject() ||
      s.size() != (s.path("version").asInt() == 2 ? 7 : 4) ||
      !integer(s.path("version"), 1, 2) ||
      (!Set.of("roundRobin", "weighted").contains(s.path("policy").asText()) &&
        !(s.path("version").asInt() == 2 &&
          s.path("policy").asText().equals("leastOutstanding"))) ||
      s.has("arrivals") == s.has("traffic")
    ) throw new Failure(
      400,
      "Use version 1 or 2, a supported policy, servers and exactly one workload. Version 2 also needs faults, healthChecks and observationEndMs."
    );
    var nodes = s.path("servers");
    if (
      !nodes.isArray() || nodes.isEmpty() || nodes.size() > 6
    ) throw new Failure(400, "Supply 1 to 6 servers.");
    Set<String> ids = new HashSet<>();
    for (var n : nodes) {
      var id = n.path("id");
      if (
        !n.isObject() ||
        n.size() != 4 ||
        !id.isTextual() ||
        !ID.matcher(id.asText()).matches() ||
        !ids.add(id.asText())
      ) throw new Failure(
        400,
        "Use unique server IDs of 1–24 letters, digits, underscores or hyphens."
      );
      if (
        !integer(n.path("serviceMs"), 1, 60000) ||
        !integer(n.path("capacity"), 0, 500) ||
        !integer(n.path("weight"), 1, 100)
      ) throw new Failure(
        400,
        id.asText() +
          " needs integer service time 1–60000 ms, capacity 0–500 and weight 1–100."
      );
    }
    if (s.has("traffic")) {
      var t = s.get("traffic");
      if (
        !t.isObject() ||
        t.size() != 2 ||
        !integer(t.path("count"), 0, 500) ||
        !integer(t.path("intervalMs"), 0, 60000)
      ) throw new Failure(
        400,
        "Use 0–500 requests at intervals of 0–60000 ms, both integers."
      );
    } else {
      var arrivals = s.get("arrivals");
      if (!arrivals.isArray() || arrivals.size() > 500) throw new Failure(
        400,
        "Supply up to 500 arrival times."
      );
      int last = 0;
      for (var t : arrivals) {
        if (!integer(t, last, 30000000)) throw new Failure(
          400,
          "Arrival times must be ordered integers from 0 to 30000000 ms."
        );
        last = t.intValue();
      }
    }
    if (s.path("version").asInt() == 1) return;
    var end = s.path("observationEndMs");
    var times = arrivals(s);
    if (
      !integer(end, Math.max(1, times[times.length - 1]), 30000000)
    ) throw new Failure(
      400,
      "Observation end must include all arrivals and be within 1–30000000 ms."
    );
    var h = s.path("healthChecks");
    if (
      !h.isObject() ||
      h.size() != 4 ||
      !h.path("enabled").isBoolean() ||
      !integer(h.path("intervalMs"), 1, 60000) ||
      !integer(h.path("failureThreshold"), 1, 5) ||
      !integer(h.path("recoveryThreshold"), 1, 5)
    ) throw new Failure(
      400,
      "Health checks require enabled, an interval of 1–60000 ms and both thresholds of 1–5."
    );
    if (
      h.get("enabled").asBoolean() &&
      end.asInt() / h.get("intervalMs").asInt() > 200
    ) throw new Failure(
      400,
      "Maximum 200 probe rounds. Increase interval or shorten observation."
    );
    var faults = s.path("faults");
    if (!faults.isArray() || faults.size() > 24) throw new Failure(
      400,
      "Provide an ordered list of up to 24 faults."
    );
    Map<String, Integer> last = new HashMap<>();
    Set<String> down = new HashSet<>();
    int previous = 0;
    for (var f : faults) {
      String id = f.path("serverId").textValue();
      if (
        !f.isObject() ||
        f.size() != 3 ||
        !ids.contains(id) ||
        !integer(f.path("timeMs"), previous, end.asInt())
      ) throw new Failure(
        400,
        "Use known server IDs and ordered fault times within observation."
      );
      previous = f.get("timeMs").asInt();
      if (last.getOrDefault(id, -1) == previous) throw new Failure(
        400,
        "Duplicate transition time for " + id
      );
      last.put(id, previous);
      String expected = down.contains(id) ? "up" : "down";
      if (!expected.equals(f.path("action").textValue())) throw new Failure(
        400,
        "Expected " + expected + " for " + id + " at " + previous + " ms."
      );
      if (!down.add(id)) down.remove(id);
    }
  }

  static int[] arrivals(JsonNode s) {
    int count = s.has("traffic")
      ? s.at("/traffic/count").asInt()
      : s.get("arrivals").size();
    int[] times = new int[count + 1];
    for (int i = 1; i <= count; i++) times[i] = s.has("traffic")
      ? (i - 1) * s.at("/traffic/intervalMs").asInt()
      : s.get("arrivals").get(i - 1).asInt();
    return times;
  }

  private static class Worker {

    final Deque<Integer> queue = new ArrayDeque<>();
    final String id;
    final int service, capacity, weight;
    int assigned, completed, rejected, failed, active, finish, peak, order, busy, hits, misses, turns;
    boolean up = true,
      eligible = true;

    Worker(JsonNode n) {
      id = n.get("id").asText();
      service = n.get("serviceMs").asInt();
      capacity = n.get("capacity").asInt();
      weight = n.get("weight").asInt();
    }

    int load() {
      return queue.size() + (active == 0 ? 0 : 1);
    }
  }

  private static final int NEVER = Integer.MAX_VALUE;
  private final List<Worker> nodes = new ArrayList<>();
  private final List<Integer> latencies = new ArrayList<>();
  private final JsonNode events, h, faults;
  private final int[] times;
  private final String policy;
  private final boolean incident;
  private final int end;
  private final ObjectNode reasons = object()
    .put("SERVER_UNAVAILABLE", 0)
    .put("NO_HEALTHY_SERVER", 0)
    .put("QUEUE_LOST", 0)
    .put("IN_FLIGHT_INTERRUPTED", 0);
  private int now, seq, cursor, round, failed;

  private static ObjectNode object() {
    return JsonNodeFactory.instance.objectNode();
  }

  private TraceAudit(JsonNode s, JsonNode events) {
    s.get("servers").forEach(n -> nodes.add(new Worker(n)));
    times = arrivals(s);
    policy = s.get("policy").asText();
    this.events = events;
    h = s.path("healthChecks");
    faults = s.path("faults");
    incident = s.get("version").asInt() == 2;
    end = s.path("observationEndMs").asInt();
  }

  static boolean matches(JsonNode s, JsonNode data) {
    try {
      validate(s);
      boolean incident = s.get("version").asInt() == 2;
      String engine = data.path("engineVersion").asText();
      if (
        !data.isObject() ||
        data.size() != 4 ||
        !data.path("version").equals(s.get("version")) ||
        (!Engine.VERSION.equals(engine) &&
          (incident || !Set.of("0.1.0", "0.2.0").contains(engine)))
      ) return false;
      var events = data.path("events");
      if (
        !events.isArray() || events.size() > (incident ? 5000 : 2500)
      ) return false;
      new TraceAudit(s, events).verify(data.path("metrics"));
      return true;
    } catch (Failure | Mismatch ex) {
      return false;
    }
  }

  private static class Mismatch extends RuntimeException {}

  private static void require(boolean ok) {
    if (!ok) throw new Mismatch();
  }

  private void consume(String type, Worker w, int id, ObjectNode payload) {
    var e = events.path(seq);
    require(
      e.isObject() &&
        e.size() == 6 &&
        integer(e.path("seq"), seq, seq) &&
        integer(e.path("timeMs"), now, now) &&
        type.equals(e.path("type").textValue()) &&
        (w == null
          ? e.path("server").isNull()
          : w.id.equals(e.path("server").textValue())) &&
        (id == 0
          ? e.path("request").isNull()
          : integer(e.path("request"), id, id)) &&
        payload.equals(e.path("payload"))
    );
    seq++;
  }

  private ObjectNode detail(Worker w, int id) {
    var p = object().put("arrivalMs", times[id]);
    return w == null
      ? p.putNull("queueDepth")
      : p.put("queueDepth", w.queue.size());
  }

  private void request(String type, Worker w, int id) {
    consume(type, w, id, detail(w, id));
  }

  private void loss(Worker w, int id, String reason) {
    consume("REQUEST_FAILED", w, id, detail(w, id).put("reason", reason));
    failed++;
    if (w != null) w.failed++;
    reasons.put(reason, reasons.get(reason).asInt() + 1);
  }

  private void start(Worker w, int id) {
    require(w.up && w.active == 0);
    w.active = id;
    w.finish = now + w.service;
    w.order = seq;
    request("SERVICE_STARTED", w, id);
  }

  private void finish(Worker w) {
    request("SERVICE_COMPLETED", w, w.active);
    latencies.add(now - times[w.active]);
    w.active = 0;
    w.completed++;
    w.busy += w.service;
    if (!w.queue.isEmpty()) start(w, w.queue.removeFirst());
  }

  private void fault(JsonNode f) {
    var w = nodes
      .stream()
      .filter(n -> n.id.equals(f.get("serverId").asText()))
      .findFirst()
      .orElseThrow();
    w.up = f.get("action").asText().equals("up");
    consume(
      w.up ? "SERVER_UP" : "SERVER_DOWN",
      w,
      0,
      object().put("up", w.up).put("eligible", w.eligible)
    );
    if (w.up) return;
    if (w.active != 0) {
      w.busy += w.service - (w.finish - now);
      loss(w, w.active, "IN_FLIGHT_INTERRUPTED");
      w.active = 0;
    }
    while (!w.queue.isEmpty()) loss(w, w.queue.removeFirst(), "QUEUE_LOST");
  }

  private void probe() {
    int rise = h.get("recoveryThreshold").asInt(),
      fall = h.get("failureThreshold").asInt();
    for (var w : nodes) {
      w.misses = w.up ? 0 : Math.min(w.misses + 1, fall);
      w.hits = w.up ? Math.min(w.hits + 1, rise) : 0;
      consume(
        "HEALTH_PROBE",
        w,
        0,
        object()
          .put("up", w.up)
          .put("eligible", w.eligible)
          .put("successes", w.hits)
          .put("failures", w.misses)
      );
      if ((w.eligible && w.misses == fall) || (!w.eligible && w.hits == rise)) {
        consume(
          "HEALTH_CHANGED",
          w,
          0,
          object().put("previous", w.eligible).put("eligible", !w.eligible)
        );
        w.eligible = !w.eligible;
        round = 0;
        nodes.forEach(n -> n.turns = 0);
      }
    }
  }

  // Weighted share deficit since the last eligibility change, without native score state.
  private Worker select() {
    int total = 0;
    for (var w : nodes) if (w.eligible) total += w.weight;
    if (total == 0) return null;
    round++;
    int winner = -1,
      best = Integer.MAX_VALUE;
    for (int i = 0; i < nodes.size(); i++) {
      var w = nodes.get(i);
      if (!w.eligible) continue;
      int rank = switch (policy) {
        case "leastOutstanding" -> w.load();
        case "weighted" -> total * w.turns - round * w.weight;
        default -> Math.floorMod(i - cursor, nodes.size());
      };
      if (rank < best) {
        best = rank;
        winner = i;
      }
    }
    cursor = winner + 1;
    var w = nodes.get(winner);
    w.turns++;
    return w;
  }

  private void arrival(int id) {
    request("REQUEST_ARRIVED", null, id);
    var w = select();
    if (w == null) {
      loss(null, id, "NO_HEALTHY_SERVER");
      return;
    }
    w.assigned++;
    request("REQUEST_ROUTED", w, id);
    if (!w.up) loss(w, id, "SERVER_UNAVAILABLE");
    else if (w.active == 0) start(w, id);
    else if (w.queue.size() < w.capacity) {
      w.queue.addLast(id);
      w.peak = Math.max(w.peak, w.queue.size());
      request("REQUEST_QUEUED", w, id);
    } else {
      w.rejected++;
      request("REQUEST_REJECTED", w, id);
    }
  }

  // Scan current owners instead of scheduling callbacks. A crash cancels ownership.
  private void verify(JsonNode metrics) {
    int a = 1,
      f = 0,
      interval = h.path("intervalMs").asInt();
    int probe = h.path("enabled").asBoolean() ? interval : NEVER;
    while (true) {
      Worker first = null;
      for (var w : nodes)
        if (
          w.active != 0 &&
          (first == null ||
            w.finish < first.finish ||
            (w.finish == first.finish && w.order < first.order))
        ) first = w;
      int change =
        f < faults.size() ? faults.get(f).get("timeMs").asInt() : NEVER;
      int arrival = a < times.length ? times[a] : NEVER;
      int nextProbe = probe <= end ? probe : NEVER;
      int next = Math.min(Math.min(arrival, change), nextProbe);
      if (first != null && first.finish <= next) {
        now = first.finish;
        finish(first);
      } else if (next == NEVER) break;
      else {
        now = next;
        if (now == change) fault(faults.get(f++));
        else if (now == nextProbe) {
          probe();
          probe += interval;
        } else arrival(a++);
      }
    }
    require(seq == events.size());
    totals(metrics, Math.max(now, end));
  }

  private static void ratio(
    JsonNode node,
    String key,
    double numerator,
    int denominator
  ) {
    var v = node.path(key);
    require(
      denominator == 0
        ? v.isNull()
        : v.isNumber() &&
          Double.isFinite(v.asDouble()) &&
          Math.abs(v.asDouble() - numerator / denominator) < 1e-10
    );
  }

  private void totals(JsonNode m, int duration) {
    var servers = m.path("servers");
    require(
      m.isObject() &&
        m.size() == (incident ? 14 : 11) &&
        servers.isArray() &&
        servers.size() == nodes.size()
    );
    int rejected = 0,
      peak = 0;
    for (int i = 0; i < nodes.size(); i++) {
      var w = nodes.get(i);
      var n = servers.get(i);
      require(
        w.load() == 0 &&
          w.assigned == w.completed + w.rejected + w.failed &&
          w.busy <= duration
      );
      var values = object()
        .put("id", w.id)
        .put("assigned", w.assigned)
        .put("completed", w.completed)
        .put("rejected", w.rejected)
        .put("maxQueue", w.peak)
        .put("busyMs", w.busy);
      if (incident) values.put("failed", w.failed);
      ratio(n, "utilization", w.busy, duration);
      values.set("utilization", n.get("utilization"));
      require(values.equals(n));
      rejected += w.rejected;
      peak = Math.max(peak, w.peak);
    }
    int count = latencies.size(),
      arrived = times.length - 1;
    require(count + rejected + failed == arrived);
    Collections.sort(latencies);
    var values = object()
      .put("arrived", arrived)
      .put("completed", count)
      .put("rejected", rejected)
      .put("queued", 0)
      .put("processing", 0)
      .put("maxQueue", peak)
      .put("durationMs", duration);
    if (incident) {
      values.put("failed", failed);
      values.set("failureReasons", reasons);
      ratio(m, "successRate", count, arrived);
    }
    if (count == 0) values.putNull("p95Ms");
    else values.put("p95Ms", latencies.get((95 * count - 1) / 100));
    for (var field : values.properties())
      require(field.getValue().equals(m.path(field.getKey())));
    ratio(m, "throughputRps", count * 1000., duration);
    ratio(
      m,
      "avgLatencyMs",
      latencies.stream().mapToLong(Integer::longValue).sum(),
      count
    );
  }
}
