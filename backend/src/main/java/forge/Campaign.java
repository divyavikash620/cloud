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
    campaign = json.readTree(
      Path.of("../campaigns/fundamentals.json").toFile()
    );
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
      if (level.path("conditions").has("labRecovered")) {
        var session = labs.get(input.path("session").asText());
        if (
          !"READY".equals(session.state) ||
          !session.recovered ||
          !session.failedOver ||
          !session.sawA ||
          !session.sawB ||
          !session.lab.equals(level.path("lab").asText())
        ) throw new Failure(422, "Finish the recovery sequence first");
      } else {
        var record = History.find(store, input.path("run").asText());
        check(level, record.get("scenario"), record.at("/result/metrics"));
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
    for (String key : List.of("policy", "traffic", "arrivals"))
      if (
        !allowed.contains(key) && !start.path(key).equals(s.path(key))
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
    for (var entry : conditions.properties()) {
      int v = entry.getValue().asInt();
      boolean passed = switch (entry.getKey()) {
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
}
