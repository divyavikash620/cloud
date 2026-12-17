package forge;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import java.util.regex.Pattern;

/** Verify recorded transitions and metrics. Routing decisions belong to C++. */
final class TraceAudit {

  private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,24}");

  private static boolean integer(JsonNode n, int low, int high) {
    return n.isInt() && n.intValue() >= low && n.intValue() <= high;
  }

  static void validate(JsonNode s) {
    if (
      !s.isObject() ||
      s.size() != 4 ||
      !integer(s.path("version"), 1, 1) ||
      !Set.of("roundRobin", "weighted").contains(s.path("policy").asText()) ||
      s.has("arrivals") == s.has("traffic")
    ) throw new Failure(
      400,
      "Use version 1, a supported policy, servers and exactly one workload."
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
  }

  private static class Worker {

    final Deque<Integer> queue = new ArrayDeque<>();
    final int service, capacity;
    int assigned, completed, rejected, active, finish, peak, order;

    Worker(JsonNode node) {
      service = node.get("serviceMs").intValue();
      capacity = node.get("capacity").intValue();
    }

    boolean matches(JsonNode m, int end) {
      int busy = completed * service;
      return (
        active == 0 &&
        queue.isEmpty() &&
        assigned == completed + rejected &&
        busy <= end &&
        eq(m, "assigned", assigned) &&
        eq(m, "completed", completed) &&
        eq(m, "rejected", rejected) &&
        eq(m, "maxQueue", peak) &&
        eq(m, "busyMs", busy) &&
        ratio(m, "utilization", busy, end)
      );
    }
  }

  private static boolean eq(JsonNode node, String name, int value) {
    return integer(node.path(name), value, value);
  }

  private static boolean ratio(
    JsonNode m,
    String key,
    double numerator,
    int denominator
  ) {
    var v = m.path(key);
    return denominator == 0
      ? v.isNull()
      : v.isNumber() &&
        Double.isFinite(v.asDouble()) &&
        Math.abs(v.asDouble() - numerator / denominator) < 1e-8;
  }

  static boolean matches(JsonNode s, JsonNode data) {
    try {
      validate(s);
    } catch (Failure e) {
      return false;
    }
    var events = data.path("events");
    var metrics = data.path("metrics");
    if (
      !eq(data, "version", 1) ||
      !Set.of("0.1.0", "0.2.0").contains(data.path("engineVersion").asText()) ||
      !events.isArray() ||
      events.size() > 2500 ||
      !metrics.path("servers").isArray()
    ) return false;
    Map<String, Worker> workers = new LinkedHashMap<>();
    for (var node : s.get("servers"))
      workers.put(node.get("id").asText(), new Worker(node));
    int count = s.has("traffic")
      ? s.at("/traffic/count").intValue()
      : s.get("arrivals").size();
    int[] arrival = new int[count + 1];
    for (int i = 1; i <= count; i++) arrival[i] = s.has("traffic")
      ? (i - 1) * s.at("/traffic/intervalMs").intValue()
      : s.get("arrivals").get(i - 1).intValue();
    List<Integer> latencies = new ArrayList<>();
    int arrived = 0,
      seq = 0,
      time = 0,
      rejected = 0,
      peak = 0;
    // Arrival -> route -> start, queue or reject is atomic. Completion
    // with a waiter must immediately start the FIFO head at the same time.
    int pending = 0;
    Worker target = null;
    for (var e : events) {
      var payload = e.path("payload");
      if (
        !eq(e, "seq", seq++) ||
        !integer(e.path("request"), 1, count) ||
        !integer(e.path("timeMs"), time, 60000000)
      ) return false;
      int id = e.get("request").intValue(),
        t = e.get("timeMs").intValue();
      if (!eq(payload, "arrivalMs", arrival[id])) return false;
      String type = e.path("type").asText();
      Worker w = workers.get(e.path("server").textValue());
      if (pending != 0) {
        if (id != pending || time != t || w == null) return false;
        if (target == null) {
          if (!type.equals("REQUEST_ROUTED")) return false;
          target = w;
          w.assigned++;
        } else {
          if (w != target) return false;
          if (w.active == 0) {
            if (!type.equals("SERVICE_STARTED")) return false;
            if (!w.queue.isEmpty() && w.queue.removeFirst() != id) return false;
            w.active = id;
            w.finish = t + w.service;
            w.order = seq;
          } else if (w.queue.size() < w.capacity) {
            if (!type.equals("REQUEST_QUEUED")) return false;
            w.queue.addLast(id);
            w.peak = Math.max(w.peak, w.queue.size());
            peak = Math.max(peak, w.peak);
          } else {
            if (!type.equals("REQUEST_REJECTED")) return false;
            w.rejected++;
            rejected++;
          }
          pending = 0;
          target = null;
        }
      } else {
        Worker first = null;
        for (var worker : workers.values())
          if (
            worker.active != 0 &&
            (first == null ||
              worker.finish < first.finish ||
              (worker.finish == first.finish && worker.order < first.order))
          ) first = worker;
        int next = arrived < count ? arrival[arrived + 1] : Integer.MAX_VALUE;
        if (first != null && first.finish <= next) {
          if (
            w != first ||
            id != first.active ||
            t != first.finish ||
            !type.equals("SERVICE_COMPLETED")
          ) return false;
          w.active = 0;
          w.completed++;
          latencies.add(t - arrival[id]);
          if (!w.queue.isEmpty()) {
            pending = w.queue.getFirst();
            target = w;
          }
        } else {
          if (
            t != next ||
            id != ++arrived ||
            !type.equals("REQUEST_ARRIVED") ||
            !e.path("server").isNull() ||
            !payload.path("queueDepth").isNull()
          ) return false;
          pending = id;
        }
      }
      if (w != null && !eq(payload, "queueDepth", w.queue.size())) return false;
      time = t;
    }
    var servers = metrics.get("servers");
    if (
      pending != 0 || arrived != count || servers.size() != workers.size()
    ) return false;
    int i = 0;
    for (var entry : workers.entrySet()) {
      var node = servers.get(i++);
      if (
        !entry.getKey().equals(node.path("id").textValue()) ||
        !entry.getValue().matches(node, time)
      ) return false;
    }
    int n = latencies.size();
    Collections.sort(latencies);
    return (
      n + rejected == count &&
      eq(metrics, "completed", n) &&
      eq(metrics, "arrived", count) &&
      eq(metrics, "rejected", rejected) &&
      eq(metrics, "queued", 0) &&
      eq(metrics, "processing", 0) &&
      eq(metrics, "durationMs", time) &&
      eq(metrics, "maxQueue", peak) &&
      ratio(metrics, "throughputRps", 1000.0 * n, time) &&
      ratio(
        metrics,
        "avgLatencyMs",
        latencies.stream().mapToLong(Integer::longValue).sum(),
        n
      ) &&
      (n == 0
        ? metrics.path("p95Ms").isNull()
        : eq(metrics, "p95Ms", latencies.get((95 * n - 1) / 100)))
    );
  }
}
