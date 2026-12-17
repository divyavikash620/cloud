package forge;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class Api {

  final Engine engine;
  final Docker docker;
  final LocalOnly local;
  final Store store;
  final ObjectMapper json;

  Api(
    Docker docker,
    Engine engine,
    LocalOnly local,
    Store store,
    ObjectMapper json
  ) {
    this.docker = docker;
    this.engine = engine;
    this.local = local;
    this.store = store;
    this.json = json;
  }

  @GetMapping("/health")
  Object health() {
    return Map.of("status", "up", "token", local.csrf);
  }

  @GetMapping("/capabilities")
  Object capabilities() {
    return Map.of(
      "engineError",
      engine.problem(),
      "dockerError",
      docker.problem()
    );
  }

  @GetMapping("/scenarios")
  Object scenarios() throws IOException {
    var list = new LinkedHashMap<String, JsonNode>();
    for (String name : List.of("unequal", "burst"))
      list.put(
        name,
        json.readTree(Path.of("../scenarios/" + name + ".json").toFile())
      );
    return list;
  }

  @PostMapping("/preview")
  Object preview(@RequestBody JsonNode scenario) {
    return Map.of(
      "scenario",
      scenario,
      "result",
      engine.execute(scenario),
      "id",
      ""
    );
  }

  @PostMapping("/simulations")
  Object run(@RequestBody JsonNode scenario) throws IOException {
    var result = engine.execute(scenario);
    String id = System.currentTimeMillis() + "-" + UUID.randomUUID();
    ObjectNode record = json.createObjectNode().put("id", id);
    record.set("scenario", scenario);
    record.set("result", result);
    synchronized (store) {
      store.write("run-" + id, record);
      for (String key : store.keys("run-").stream().skip(20).toList())
        store.remove(key);
    }
    return record;
  }

  private JsonNode record(String key) throws IOException {
    var value = store.read(key);
    if (
      !value.isMissingNode() &&
      (!key.equals("run-" + value.path("id").asText()) ||
        !Engine.compatible(value.path("scenario"), value.path("result")))
    ) throw new Failure(
      500,
      "Incompatible experiment " + key + ".json. Move this file aside."
    );
    return value;
  }

  @GetMapping("/simulations/{id}")
  JsonNode find(@PathVariable String id) throws IOException {
    var record = record("run-" + id);
    if (record.isMissingNode()) throw new Failure(
      404,
      "Experiment expired or unknown"
    );
    return record;
  }

  @GetMapping("/simulations")
  Object history() throws IOException {
    var list = json.createArrayNode();
    synchronized (store) {
      for (String key : store.keys("run-")) {
        var r = record(key);
        list.add(
          json
            .createObjectNode()
            .put("id", r.path("id").asText())
            .put("policy", r.at("/scenario/policy").asText())
            .set("summary", r.path("result").path("metrics"))
        );
      }
    }
    return list;
  }
}
