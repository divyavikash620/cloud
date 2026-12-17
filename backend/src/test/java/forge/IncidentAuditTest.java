package forge;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.nio.file.*;
import java.util.*;
import java.util.function.Consumer;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;

class IncidentAuditTest {

  final ObjectMapper json = new ObjectMapper();
  final Engine engine = new Engine(
    "../engine/build/cloudforge",
    new Processes(),
    json
  );

  ObjectNode scenario(String name) throws Exception {
    return (ObjectNode) json.readTree(
      Path.of("../scenarios/" + name + ".json").toFile()
    );
  }

  ObjectNode event(ObjectNode r, String type) {
    for (var e : r.path("events"))
      if (type.equals(e.path("type").asText())) return (ObjectNode) e;
    throw new AssertionError(type);
  }

  void reject(JsonNode s, ObjectNode r, Consumer<ObjectNode> change) {
    var copy = r.deepCopy();
    change.accept(copy);
    var events = (ArrayNode) copy.get("events");
    for (int i = 0; i < events.size(); i++) ((ObjectNode) events.get(i)).put(
      "seq",
      i
    );
    assertFalse(TraceAudit.matches(s, copy));
  }

  @Test
  void inputs() throws Exception {
    for (String change : List.of(
      "{\"version\":3}",
      "{\"observationEndMs\":29}",
      "{\"observationEndMs\":2010}",
      "{\"traffic\":{}}",
      "{\"healthChecks\":null}",
      "{\"extra\":true}"
    )) {
      var s = scenario("crash");
      s.setAll((ObjectNode) json.readTree(change));
      assertThrows(Failure.class, () -> TraceAudit.validate(s));
    }
    for (String change : List.of(
      "{\"action\":\"up\"}",
      "{\"timeMs\":20}",
      "{\"serverId\":\"x\"}",
      "{\"timeMs\":1.5}"
    )) {
      var s = scenario("crash");
      ((ObjectNode) s.at("/faults/0")).setAll(
        (ObjectNode) json.readTree(change)
      );
      assertThrows(Failure.class, () -> TraceAudit.validate(s));
    }
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void corruptedEvents() throws Exception {
    var s = scenario("crash");
    var result = (ObjectNode) engine.execute(s);
    for (String name : List.of(
      "SERVER_DOWN",
      "SERVER_UP",
      "HEALTH_PROBE",
      "HEALTH_CHANGED",
      "REQUEST_FAILED",
      "SERVICE_COMPLETED"
    )) {
      reject(s, result, r ->
        ((ArrayNode) r.get("events")).remove(event(r, name).get("seq").asInt())
      );
      reject(s, result, r -> {
        var e = event(r, name);
        ((ArrayNode) r.get("events")).insert(
          e.get("seq").asInt(),
          e.deepCopy()
        );
      });
      reject(s, result, r -> event(r, name).put("timeMs", 2));
    }
    reject(s, result, r ->
      ((ObjectNode) event(r, "HEALTH_PROBE").get("payload")).put("failures", 0)
    );
    reject(s, result, r ->
      ((ObjectNode) event(r, "HEALTH_CHANGED").get("payload")).put(
        "eligible",
        true
      )
    );
    reject(s, result, r ->
      ((ObjectNode) event(r, "REQUEST_FAILED").get("payload")).put(
        "reason",
        "QUEUE_LOST"
      )
    );
    reject(s, result, r -> event(r, "SERVICE_COMPLETED").put("request", 1));
    reject(s, result, r -> event(r, "SERVER_UP").put("request", 1));
    reject(s, result, r ->
      ((ObjectNode) event(r, "REQUEST_QUEUED").get("payload")).put(
        "queueDepth",
        0
      )
    );
    reject(s, result, r -> r.put("engineVersion", "0.2.0"));
    reject(s, result, r -> r.put("version", 1));
    for (String k : List.of(
      "failed",
      "durationMs",
      "successRate",
      "p95Ms",
      "avgLatencyMs",
      "rejected"
    ))
      reject(s, result, r -> ((ObjectNode) r.get("metrics")).put(k, 999));
    reject(s, result, r ->
      ((ObjectNode) r.at("/metrics/servers/0")).put("busyMs", 30)
    );
    reject(s, result, r ->
      ((ObjectNode) r.at("/metrics/failureReasons")).put("QUEUE_LOST", 0)
    );
    var b = scenario("incident");
    var two = (ObjectNode) engine.execute(b);
    reject(b, two, r -> event(r, "HEALTH_PROBE").put("server", "B"));
    reject(b, two, r -> {
      for (var e : r.get("events"))
        if (
          e.get("timeMs").asInt() == 80 &&
          e.get("type").asText().equals("REQUEST_ROUTED")
        ) ((ObjectNode) e).put("server", "B");
    });
    reject(b, two, r -> event(r, "REQUEST_ROUTED").put("server", "B"));
    ((ObjectNode) s.at("/servers/0")).put("capacity", 3);
    reject(s, (ObjectNode) engine.execute(s), r -> {
      for (var e : r.get("events"))
        if (e.at("/payload/reason").asText().equals("QUEUE_LOST")) (
          (ObjectNode) e
        ).put("request", 3);
    });
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void mixedHistory(@TempDir Path dir) throws Exception {
    Store store = new FilesStore(dir.toString(), json);
    var path = Path.of("src/test/resources/historical");
    var old = json.readTree(path.resolve("input.json").toFile());
    var record = json.createObjectNode();
    for (String v : List.of("0.1", "0.2", "0.3", "incident")) {
      var s = v.equals("incident") ? scenario(v) : old;
      var result =
        v.startsWith("0.") && !v.equals("0.3")
          ? json.readTree(path.resolve(v + ".json").toFile())
          : engine.execute(s);
      record.set("scenario", s);
      record.set("result", result);
      History.save(store, record);
      assertEquals(record, History.find(store, record.get("id").asText()));
    }
    assertEquals(4, History.list(store, json).rows().size());
    ((ObjectNode) record.path("result")).put("engineVersion", "9.0.0");
    store.write("run-" + record.get("id").asText(), record);
    assertEquals(3, History.list(store, json).rows().size());
    assertEquals(1, History.list(store, json).skipped());
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void largeTrace(@TempDir Path dir) throws Exception {
    var s = scenario("crash");
    s.put("observationEndMs", 12000000);
    ((ObjectNode) s.get("healthChecks")).put("intervalMs", 60000);
    var nodes = s.putArray("servers");
    for (int i = 0; i < 6; i++) nodes
      .addObject()
      .put("id", "x".repeat(23) + i)
      .put("capacity", 500)
      .put("weight", 1)
      .put("serviceMs", 60000);
    var faults = s.putArray("faults");
    for (int i = 1; i <= 24; i++) faults
      .addObject()
      .put("timeMs", 60000 * i)
      .put("serverId", "x".repeat(23) + "0")
      .put("action", i % 2 == 0 ? "up" : "down");
    s
      .putArray("arrivals")
      .addAll(Collections.nCopies(500, IntNode.valueOf(12000000)));
    var result = engine.execute(s);
    assertEquals(3742, result.get("events").size());
    var record = json.createObjectNode();
    record.set("result", result);
    record.set("scenario", s);
    var store = new FilesStore(dir.toString(), json);
    History.save(store, record);
    assertEquals(record, History.find(store, record.get("id").asText()));
  }

  @Test
  void bounds(@TempDir Path dir) throws Exception {
    var store = new FilesStore(dir.toString(), json);
    assertThrows(Failure.class, () ->
      store.write(
        "run-x",
        json.createObjectNode().put("x", "x".repeat(1638401))
      )
    );
    var script = Files.writeString(
      dir.resolve("output.sh"),
      "#!/bin/sh\nhead -c 1572866 /dev/zero\n"
    );
    assertTrue(script.toFile().setExecutable(true));
    assertEquals(
      502,
      assertThrows(Failure.class, () ->
        new Processes().runIncident(script.toString(), new byte[0])
      ).status
    );
  }
}
