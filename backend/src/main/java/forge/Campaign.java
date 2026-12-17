package forge;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Campaign {

  private final Store store;
  private final Labs labs;
  private final JsonNode campaign;
  private final ObjectMapper json;

  Campaign(Store store, ObjectMapper json, Labs labs) throws IOException {
    this.store = store;
    this.labs = labs;
    this.json = json;
    var course = json
      .createObjectNode()
      .put("version", 1)
      .put("title", "CloudForge");
    var chapters = course.putArray("chapters");
    var levels = course.putArray("levels");
    for (String name : List.of("fundamentals", "reliability")) {
      var definition = json.readTree(
        Path.of("../campaigns/" + name + ".json").toFile()
      );
      if (
        !definition.path("levels").isArray() ||
        definition.path("levels").isEmpty()
      ) throw new IOException("Missing missions in " + name);
      var ids = chapters
        .addObject()
        .put("id", name)
        .put("title", definition.get("title").asText())
        .putArray("levels");
      for (var level : definition.get("levels")) {
        ids.add(level.path("id").asText());
        levels.add(level);
      }
    }
    verifyDefinitions(levels);
    campaign = course;
  }

  static void verifyDefinitions(ArrayNode levels) {
    var seen = new HashSet<String>();
    var fields = Set.of(
      "count",
      "weight",
      "policy",
      "traffic",
      "capacity",
      "serviceMs",
      "enabled",
      "intervalMs",
      "failureThreshold",
      "recoveryThreshold"
    );
    var criteria = Set.of(
      "completed",
      "rejected",
      "failed",
      "policy",
      "minRejected",
      "minQueue",
      "maxP95",
      "labRecovered",
      "servers",
      "unavailable",
      "cycle",
      "observedCycle",
      "recoveredBy",
      "servedAfter",
      "servedB"
    );
    for (var l : levels) {
      String id = l.path("id").asText("");
      if (
        id.isBlank() ||
        !l.path("allowed").isArray() ||
        !l.path("prerequisites").isArray() ||
        !l.path("conditions").isObject() ||
        l.path("conditions").isEmpty()
      ) throw new IllegalArgumentException("Incomplete mission " + id);
      // Only earlier missions can be required. This also rules out every cycle.
      for (var key : l.path("prerequisites"))
        if (!seen.contains(key.asText())) throw new IllegalArgumentException(
          "Unknown or cyclic prerequisite in " + id
        );
      if (!seen.add(id)) throw new IllegalArgumentException(
        "Duplicate mission " + id
      );
      for (var key : l.path("allowed"))
        if (!fields.contains(key.asText())) throw new IllegalArgumentException(
          "Unknown edit in " + id
        );
      for (var e : l.path("conditions").properties()) {
        var v = e.getValue();
        boolean valid = switch (e.getKey()) {
          case
            "cycle",
            "observedCycle",
            "servedAfter",
            "servedB",
            "labRecovered" -> v.isBoolean() && v.asBoolean();
          case "policy" -> Set.of(
            "weighted",
            "roundRobin",
            "leastOutstanding"
          ).contains(v.asText());
          default -> v.isInt() && v.asInt() >= 0;
        };
        if (
          !valid || !criteria.contains(e.getKey())
        ) throw new IllegalArgumentException(
          "Invalid criterion " + e.getKey() + " in " + id
        );
      }
      if (
        l.path("conditions").has("labRecovered") &&
        !"balance".equals(l.path("lab").asText())
      ) throw new IllegalArgumentException("Missing balance lab for " + id);
      if (!l.path("initial").isNull()) TraceAudit.validate(l.path("initial"));
      else if (
        !l.path("conditions").has("labRecovered")
      ) throw new IllegalArgumentException("Missing evidence for " + id);
    }
  }

  @GetMapping("/campaigns")
  JsonNode campaign() {
    return campaign;
  }

  @GetMapping("/progress")
  synchronized ObjectNode progress() throws IOException {
    var data = store.read("progress");
    if (data.isMissingNode()) return json.createObjectNode();
    for (var value : data)
      if (!value.isBoolean()) throw new Failure(
        500,
        "Invalid progress.json. Restore a backup or reset campaign progress."
      );
    return (ObjectNode) data;
  }

  @DeleteMapping("/progress")
  synchronized Object reset() throws IOException {
    store.remove("progress");
    return Map.of();
  }

  @PostMapping("/challenges/{id}/validate")
  synchronized Object validate(
    @PathVariable String id,
    @RequestBody JsonNode input
  ) throws IOException {
    var progress = progress();
    for (var level : campaign.path("levels")) {
      if (!level.path("id").asText().equals(id)) continue;
      for (var key : level.path("prerequisites"))
        if (!progress.path(key.asText()).asBoolean()) throw new Failure(
          409,
          "Complete earlier levels first"
        );
      boolean simulation = !level.path("initial").isNull(),
        lab = level.path("conditions").has("labRecovered");
      if (
        simulation && input.path("run").asText("").isBlank()
      ) throw new Failure(
        422,
        "Run and save this simulation before validating."
      );
      if (
        !input.isObject() || input.size() > (simulation && lab ? 2 : 1)
      ) throw new Failure(400, "Submit only saved run and lab session IDs.");
      if (simulation) {
        var record = History.find(store, input.path("run").asText());
        var m = record.at("/result/metrics");
        check(level, record.get("scenario"), m);
        checkIncident(level.path("conditions"), record.at("/result/events"));
      }
      if (lab) {
        if (input.path("session").asText("").isBlank()) throw new Failure(
          422,
          "Complete the balance lab and keep the session open for validation."
        );
        var session = labs.get(input.path("session").asText());
        if (
          !"READY".equals(session.state) ||
          !session.recovered ||
          !session.failedOver ||
          !session.sawA ||
          !session.sawB ||
          !session.lab.equals(level.path("lab").asText())
        ) throw new Failure(
          422,
          "Verify A and B, stop B, measure A, restart B and measure B again in the current session."
        );
      }
      progress.put(id, true);
      store.write("progress", progress);
      return progress;
    }
    throw new Failure(404, "Unknown challenge");
  }

  static void check(JsonNode level, JsonNode s, JsonNode m) {
    var start = level.get("initial");
    Set<String> allowed = new HashSet<>();
    level.path("allowed").forEach(k -> allowed.add(k.asText()));
    boolean valid = true;
    for (String key : List.of(
      "version",
      "policy",
      "traffic",
      "arrivals",
      "observationEndMs",
      "faults"
    ))
      if (
        !allowed.contains(key) && !start.path(key).equals(s.path(key))
      ) valid = false;
    for (String key : List.of(
      "enabled",
      "intervalMs",
      "failureThreshold",
      "recoveryThreshold"
    ))
      if (
        !allowed.contains(key) &&
        !start
          .path("healthChecks")
          .path(key)
          .equals(s.path("healthChecks").path(key))
      ) valid = false;
    var nodes = start.get("servers");
    if (
      !allowed.contains("count") && s.get("servers").size() != nodes.size()
    ) valid = false;
    int i = 0;
    for (var node : s.get("servers")) {
      var initial = nodes.get(i % nodes.size());
      if (
        i < nodes.size() && !node.path("id").equals(initial.path("id"))
      ) valid = false;
      for (String key : List.of("serviceMs", "capacity", "weight"))
        if (
          !allowed.contains(key) && !node.path(key).equals(initial.path(key))
        ) valid = false;
      i++;
    }
    if (!valid) throw new Failure(
      422,
      "Use only permitted changes from the starting scenario"
    );
    var conditions = level.get("conditions");
    if (
      conditions.has("failed") &&
      conditions.get("failed").asInt() == 0 &&
      m.path("failed").asInt() > 0
    ) throw new Failure(
      422,
      "Objective not met. Lost " +
        m.get("failed").asInt() +
        " requests. Check whether probes exclude B before traffic reaches it."
    );
    if (
      conditions.has("rejected") && m.path("rejected").asInt() > 0
    ) throw new Failure(
      422,
      "Objective not met. " +
        m.get("rejected").asInt() +
        " capacity rejections. Inspect the selected workers and waiting slots."
    );
    for (var entry : conditions.properties()) {
      int v = entry.getValue().asInt();
      if (
        entry.getKey().equals("failed") && m.path("failed").asInt() != v
      ) throw new Failure(
        422,
        "Objective not met. Lost " +
          m.path("failed").asInt() +
          " requests. Check detection timing and physical outages."
      );
      boolean passed = switch (entry.getKey()) {
        case "rejected", "failed" -> m.path(entry.getKey()).asInt(-1) == v;
        case "unavailable" -> m
          .at("/failureReasons/SERVER_UNAVAILABLE")
          .asInt() ==
        v;
        case "servedB" -> m.at("/servers/1/completed").asInt() > 0;
        case
          "observedCycle",
          "cycle",
          "recoveredBy",
          "servedAfter",
          "labRecovered" -> true; // Verified against independent evidence in validate().
        case "policy" -> entry.getValue().equals(s.get("policy"));
        case "servers" -> i == v;
        case "minQueue" -> m.path("maxQueue").asInt() >= v;
        case "minRejected" -> m.path("rejected").asInt() >= v;
        case "maxP95" -> m.path("p95Ms").asDouble(Double.POSITIVE_INFINITY) <=
        v;
        case "completed" -> m.path("completed").asInt() == v;
        default -> false;
      };
      if (!passed) throw new Failure(
        422,
        "Objective not met. " + level.path("objective").asText()
      );
    }
  }

  // Chapter II fixes B's single outage. Evidence has to occur in the right order.
  static void checkIncident(JsonNode c, JsonNode events) {
    if (!c.has("cycle") && !c.has("observedCycle")) return;
    boolean down = false,
      up = false,
      excluded = false,
      served = false;
    int returned = -1;
    Set<Integer> routedAfter = new HashSet<>();
    for (var e : events) {
      if (!"B".equals(e.path("server").asText())) continue;
      switch (e.get("type").asText()) {
        case "SERVER_DOWN" -> {
          down = true;
          up = excluded = served = false;
          returned = -1;
          routedAfter.clear();
        }
        case "SERVER_UP" -> up = down;
        case "HEALTH_CHANGED" -> {
          if (!e.at("/payload/eligible").asBoolean() && down && !up) excluded =
            true;
          if (
            e.at("/payload/eligible").asBoolean() && up && excluded
          ) returned = e.get("timeMs").asInt();
        }
        case "REQUEST_ROUTED" -> {
          if (returned >= 0) routedAfter.add(e.get("request").asInt());
        }
        case "SERVICE_COMPLETED" -> {
          if (routedAfter.contains(e.get("request").asInt())) served = true;
        }
      }
    }
    if (!up) throw new Failure(422, "Missing B's physical outage or recovery.");
    if (c.has("observedCycle") && !excluded) throw new Failure(
      422,
      "B was never excluded during the outage. Check probe timing."
    );
    if (c.has("observedCycle") && returned < 0) throw new Failure(
      422,
      "Recovery was not observed before the window closed."
    );
    if (
      c.has("recoveredBy") && returned > c.get("recoveredBy").asInt()
    ) throw new Failure(
      422,
      "B returned at " +
        returned +
        " ms. Confirm recovery by " +
        c.get("recoveredBy") +
        " ms."
    );
    if (c.has("servedAfter") && !served) throw new Failure(
      422,
      "Complete a request routed to B after re-admission."
    );
  }
}
