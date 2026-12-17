package forge;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;

class ReliabilityTest {

  final ObjectMapper json = new ObjectMapper();
  final Engine engine = new Engine(
    "../engine/build/cloudforge",
    new Processes(),
    json
  );

  @Test
  void malformedScenariosDoNotLaunchTheEngine() throws Exception {
    var missing = new Engine("./missing", new Processes(), json);
    for (String field : List.of(
      "\"traffic\":{\"count\":1.0,\"intervalMs\":5}",
      "\"arrivals\":[0,2,1]",
      "\"arrivals\":[null]",
      "\"arrivals\":[0],\"extra\":1",
      "\"arrivals\":[4294967297]"
    )) {
      var s = json.readTree(
        "{\"version\":1,\"policy\":\"roundRobin\",\"servers\":[{\"id\":\"a\",\"serviceMs\":10,\"capacity\":1,\"weight\":1}]," +
          field +
          "}"
      );
      assertEquals(
        400,
        assertThrows(Failure.class, () -> missing.execute(s)).status
      );
    }
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void rejectDamagedTraceAndMetrics() throws Exception {
    var s = json.readTree(Path.of("../scenarios/burst.json").toFile());
    var r = engine.execute(s);
    for (String path : List.of(
      "/events/0/timeMs",
      "/events/1/request",
      "/events/2/type",
      "/events/5/payload/queueDepth",
      "/events/1/seq",
      "/metrics/maxQueue",
      "/metrics/servers/0/utilization",
      "/metrics/p95Ms",
      "/metrics/avgLatencyMs",
      "/metrics/throughputRps"
    )) {
      JsonNode bad = r.deepCopy();
      int split = path.lastIndexOf('/');
      ((ObjectNode) bad.at(path.substring(0, split))).put(
        path.substring(split + 1),
        999
      );
      assertFalse(TraceAudit.matches(s, bad), path);
    }
    JsonNode truncated = r.deepCopy();
    var events = (ArrayNode) truncated.get("events");
    events.remove(events.size() - 1);
    assertFalse(TraceAudit.matches(s, truncated));
    var big = (ObjectNode) s.deepCopy();
    big
      .putArray("arrivals")
      .addAll(Collections.nCopies(500, IntNode.valueOf(30000000)));
    ((ObjectNode) big.at("/servers/0")).put("capacity", 500).put(
      "serviceMs",
      60000
    );
    assertEquals(2499, engine.execute(big).get("events").size());
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void historySurvivesDamageAndEviction(@TempDir Path dir) throws Exception {
    Store store = new FilesStore(dir.toString(), json);
    var s = json.readTree(Path.of("../scenarios/unequal.json").toFile());
    var record = json.createObjectNode();
    record.set("scenario", s);
    record.set("result", engine.execute(s));
    ((ObjectNode) record.get("result")).put("engineVersion", "0.1.0");
    Files.writeString(dir.resolve("run-not-an-experiment.json"), "untouched");
    for (int i = 0; i < 24; i++) History.save(store, record);
    var keys = History.keys(store);
    assertEquals(20, keys.size());
    assertEquals(
      "untouched",
      Files.readString(dir.resolve("run-not-an-experiment.json"))
    );
    assertEquals(20, History.list(store, json).rows().size());
    Files.writeString(dir.resolve(keys.get(0) + ".json"), "{");
    var corrupt = store.read(keys.get(1));
    ((ObjectNode) corrupt.at("/result/metrics")).put("completed", 0);
    store.write(keys.get(1), corrupt);
    store.remove(keys.get(2));
    var result = History.list(store, json);
    assertEquals(17, result.rows().size());
    assertEquals(2, result.skipped());
    assertEquals(
      404,
      assertThrows(Failure.class, () ->
        History.find(store, keys.get(2).substring(4))
      ).status
    );
    assertEquals(
      422,
      assertThrows(Failure.class, () ->
        History.find(store, keys.get(1).substring(4))
      ).status
    );
    assertThrows(Failure.class, () ->
      new Campaign(
        store,
        json,
        new Labs(new Docker(new Processes()), store, json)
      ).validate(
        "first",
        json.createObjectNode().put("run", keys.get(1).substring(4))
      )
    );
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void corruptFutureTimestampCannotPoisonNewIds(@TempDir Path dir)
    throws Exception {
    var store = new FilesStore(dir.toString(), json);
    Files.writeString(
      dir.resolve("run-9999999999999-" + UUID.randomUUID() + ".json"),
      "{"
    );
    var scenario = json.readTree(Path.of("../scenarios/unequal.json").toFile());
    var record = json.createObjectNode();
    record.set("scenario", scenario);
    record.set("result", engine.execute(scenario));
    History.save(store, record);
    var listing = History.list(store, json);
    assertEquals(1, listing.skipped());
    assertEquals(1, listing.rows().size());
    String id = record.path("id").asText();
    assertEquals(id, listing.rows().get(0).path("id").asText());
    assertEquals(record, History.find(store, id));
  }
}
