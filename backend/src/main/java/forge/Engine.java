package forge;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class Engine {

  private final String path;
  private final Processes processes;
  private final ObjectMapper json;
  private final Semaphore slots = new Semaphore(2);

  Engine(
    @Value("${forge.engine}") String path,
    Processes processes,
    ObjectMapper json
  ) {
    this.path = path;
    this.processes = processes;
    this.json = json;
  }

  JsonNode execute(JsonNode scenario) {
    if (
      !scenario.isObject() ||
      !scenario.path("version").isIntegralNumber() ||
      scenario.path("version").asInt() != 1 ||
      !scenario.path("servers").isArray() ||
      scenario.get("servers").size() > 6 ||
      scenario.path("arrivals").size() > 500
    ) throw new Failure(400, "Expected a bounded v1 scenario");
    if (!slots.tryAcquire()) throw new Failure(
      429,
      "Both simulation slots are occupied"
    );
    try {
      byte[] bytes = json.writeValueAsBytes(scenario);
      if (bytes.length > 32768) throw new Failure(413, "Scenario too large");
      var result = processes.run(List.of(path), bytes, 5);
      JsonNode data = json.readTree(result.out());
      if (result.exit() == 2 && data.has("message")) throw new Failure(
        400,
        data.path("message").asText()
      );
      if (
        result.exit() != 0 || !compatible(scenario, data)
      ) throw new IOException();
      return data;
    } catch (IOException e) {
      throw new Failure(
        502,
        "Invalid engine response. Rebuild CloudForge engine 0.1.0."
      );
    } finally {
      slots.release();
    }
  }

  private static final Set<String> TYPES = Set.of(
    "REQUEST_ARRIVED",
    "REQUEST_ROUTED",
    "REQUEST_QUEUED",
    "REQUEST_REJECTED",
    "SERVICE_STARTED",
    "SERVICE_COMPLETED"
  );

  static boolean compatible(JsonNode scenario, JsonNode data) {
    var m = data.path("metrics");
    var events = data.path("events");
    int count = scenario.has("traffic")
      ? scenario.at("/traffic/count").asInt(-1)
      : scenario.path("arrivals").size();
    if (
      data.path("version").asInt() != 1 ||
      !"0.1.0".equals(data.path("engineVersion").asText()) ||
      !events.isArray() ||
      events.size() > 2500 ||
      !m.path("servers").isArray() ||
      m.get("servers").size() != scenario.path("servers").size()
    ) return false;
    for (String key : List.of(
      "arrived",
      "completed",
      "rejected",
      "queued",
      "processing",
      "maxQueue",
      "durationMs"
    ))
      if (!m.path(key).isInt() || m.path(key).intValue() < 0) return false;
    if (
      m.get("arrived").intValue() != count ||
      m.path("completed").asInt() + m.path("rejected").asInt() != count ||
      m.path("queued").asInt() != 0 ||
      m.path("processing").asInt() != 0
    ) return false;
    for (String key : List.of("p95Ms", "avgLatencyMs", "throughputRps"))
      if (
        count == 0 ? !m.path(key).isNull() : !m.path(key).isNumber()
      ) return false;
    Set<String> ids = new HashSet<>();
    int index = 0;
    for (var node : m.get("servers")) {
      if (
        !node
          .path("id")
          .equals(scenario.path("servers").get(index++).path("id"))
      ) return false;
      ids.add(node.path("id").asText());
      for (String key : List.of(
        "assigned",
        "completed",
        "rejected",
        "busyMs",
        "maxQueue"
      ))
        if (!node.path(key).isInt()) return false;
      if (
        count == 0
          ? !node.path("utilization").isNull()
          : !node.path("utilization").isNumber()
      ) return false;
    }
    int seq = 0,
      time = 0,
      arrivals = 0,
      completions = 0,
      rejections = 0;
    for (var e : events) {
      var type = e.path("type").asText();
      if (
        !TYPES.contains(type) ||
        e.path("seq").asInt(-1) != seq++ ||
        e.path("timeMs").asInt(-1) < time ||
        !e.path("request").isInt() ||
        e.path("request").asInt() < 1 ||
        e.path("request").asInt() > count ||
        !e.at("/payload/arrivalMs").isInt()
      ) return false;
      time = e.get("timeMs").asInt();
      if (type.equals("REQUEST_ARRIVED")) arrivals++;
      else if (
        !ids.contains(e.path("server").asText()) ||
        !e.at("/payload/queueDepth").isInt()
      ) return false;
      if (type.equals("SERVICE_COMPLETED")) completions++;
      if (type.equals("REQUEST_REJECTED")) rejections++;
    }
    return (
      arrivals == count &&
      completions == m.get("completed").asInt() &&
      rejections == m.get("rejected").asInt()
    );
  }

  String problem() {
    try {
      execute(
        json.readTree(
          "{\"version\":1,\"policy\":\"roundRobin\",\"servers\":[{\"id\":\"test\",\"serviceMs\":1,\"capacity\":0,\"weight\":1}],\"arrivals\":[0]}"
        )
      );
      return "";
    } catch (Exception e) {
      return e.getMessage();
    }
  }
}
