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
    var problem = engine.problem();
    return Map.of(
      "backendVersion",
      Objects.toString(Api.class.getPackage().getImplementationVersion(), "development"),
      "javaVersion",
      Runtime.version().feature(),
      "engineError",
      problem,
      "engineVersion",
      problem.isBlank() ? Engine.VERSION : "",
      "dockerError",
      docker.problem()
    );
  }

  @GetMapping("/scenarios")
  Object scenarios() throws IOException {
    var list = new LinkedHashMap<String, JsonNode>();
    for (String name : List.of("unequal", "burst", "incident", "crash"))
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
    ObjectNode record = json.createObjectNode();
    record.set("scenario", scenario);
    record.set("result", result);
    History.save(store, record);
    return record;
  }

  @GetMapping("/simulations/{id}")
  JsonNode find(@PathVariable String id) throws IOException {
    return History.find(store, id);
  }

  @GetMapping("/simulations")
  Object history(jakarta.servlet.http.HttpServletResponse response)
    throws IOException {
    var listing = History.list(store, json);
    response.setIntHeader("X-CloudForge-Skipped", listing.skipped());
    return listing.rows();
  }
}
