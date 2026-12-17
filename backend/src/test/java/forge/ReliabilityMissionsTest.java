package forge;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.nio.file.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;

class ReliabilityMissionsTest {

  final ObjectMapper json = new ObjectMapper();
  final Engine engine = new Engine(
    "../engine/build/cloudforge",
    new Processes(),
    json
  );

  @TempDir
  Path dir;

  Store store;
  Campaign course;

  @BeforeEach
  void start() throws Exception {
    store = new FilesStore(dir.toString(), json);
    course = new Campaign(
      store,
      json,
      new Labs(new Docker(new Processes()), store, json)
    );
  }

  @Test
  void definitions() {
    var levels = (ArrayNode) course.campaign().get("levels");
    assertEquals(12, levels.size());
    var duplicate = levels.deepCopy();
    duplicate.add(levels.get(0));
    assertThrows(IllegalArgumentException.class, () ->
      Campaign.verifyDefinitions(duplicate)
    );
    for (String key : new String[] {
      "allowed",
      "prerequisites",
      "conditions",
      "initial",
    }) {
      var broken = levels.deepCopy();
      var level = (ObjectNode) broken.get(6);
      if (key.equals("initial")) ((ObjectNode) level.get(key)).put(
        "policy",
        "unknown"
      );
      else if (key.equals("conditions")) ((ObjectNode) level.get(key)).put(
        "fake",
        1
      );
      else ((ArrayNode) level.get(key)).add("incident-finale");
      assertThrows(RuntimeException.class, () ->
        Campaign.verifyDefinitions(broken)
      );
    }
  }

  static ObjectNode solve(JsonNode level) {
    ObjectNode s = level.get("initial").deepCopy();
    var h = (ObjectNode) s.get("healthChecks");
    switch (level.get("id").asText()) {
      case "incident-detection" -> h.put("enabled", true);
      case "incident-routing" -> s.put("policy", "leastOutstanding");
      case "incident-surge" -> s
        .get("servers")
        .forEach(n -> ((ObjectNode) n).put("capacity", 3));
      case "incident-recovery" -> h.put("recoveryThreshold", 2);
      case "incident-finale" -> {
        h.put("enabled", true);
        s.get("servers").forEach(n -> ((ObjectNode) n).put("capacity", 2));
      }
    }
    return s;
  }

  ObjectNode save(ObjectNode s) throws Exception {
    var record = json.createObjectNode();
    record.set("scenario", s);
    record.set("result", engine.execute(s));
    History.save(store, record);
    return json.createObjectNode().put("run", record.get("id").asText());
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void flagsCannotReplaceOrderedCapstoneObservations() throws Exception {
    var s = new Labs.Session();
    s.id = "test";
    s.lab = "balance";
    s.state = "READY";
    s.sawA = s.sawB = s.failedOver = s.recovered = true;
    var a = new Docker.Sample(200, "backend-a", 1);
    var b = new Docker.Sample(200, "backend-b", 1);
    s.evidence.observe(false, java.util.List.of(a, b));
    s.evidence.stopped(10);
    s.evidence.restarted(20);
    s.evidence.observe(false, java.util.List.of(a, b));
    var labs = new Labs(new Docker(new Processes()), store, json) {
      @Override
      Session get(String id) {
        return s;
      }
    };
    var capstone = new Campaign(store, json, labs);
    store.write(
      "progress",
      json.createObjectNode().put("incident-recovery", true)
    );
    var body = save(solve(capstone.campaign().at("/levels/11"))).put(
      "session",
      s.id
    );
    assertEquals(
      422,
      assertThrows(Failure.class, () ->
        capstone.validate("incident-finale", body)
      ).status
    );
    assertFalse(capstone.progress().has("incident-finale"));
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_NATIVE", matches = "1")
  void verifyEveryChallenge() throws Exception {
    var levels = course.campaign().get("levels");
    assertEquals(
      409,
      assertThrows(Failure.class, () ->
        course.validate("incident-failure", json.createObjectNode())
      ).status
    );
    store.write("progress", json.createObjectNode().put("alpha", true));
    for (int index = 6; index < 12; index++) {
      var l = levels.get(index);
      String id = l.get("id").asText();
      ObjectNode initial = l.get("initial").deepCopy();
      if (index == 6) ((ObjectNode) initial.get("healthChecks")).put(
        "enabled",
        true
      );
      var wrong = save(initial);
      assertEquals(
        422,
        assertThrows(Failure.class, () -> course.validate(id, wrong)).status
      );
      ObjectNode s = solve(l);
      var forbidden = s
        .deepCopy()
        .put("observationEndMs", s.get("observationEndMs").asInt() + 1);
      var changed = save(forbidden);
      assertEquals(
        422,
        assertThrows(Failure.class, () -> course.validate(id, changed)).status
      );
      assertFalse(course.progress().has(id));
      var body = save(s);
      var result = History.find(store, body.path("run").asText()).get("result");
      var m = result.get("metrics");
      assertEquals(
        index == 6 ? 6 : index == 11 ? 12 : 8,
        m.get("completed").asInt()
      );
      assertEquals(
        new int[] { 20, 20, 100, 80, 20, 60 }[index - 6],
        m.get("p95Ms").asInt()
      );
      if (index == 11) {
        assertThrows(Failure.class, () ->
          course.validate(id, json.createObjectNode().put("session", "pretend"))
        );
        assertTrue(
          assertThrows(Failure.class, () -> course.validate(id, body))
            .getMessage()
            .contains("balance lab")
        );
        assertThrows(Failure.class, () ->
          course.validate(id, body.put("session", "nonexistent"))
        );
        assertFalse(course.progress().has(id));
        continue;
      }
      course.validate(id, body);
      assertTrue(
        new Campaign(
          store,
          json,
          new Labs(new Docker(new Processes()), store, json)
        )
          .progress()
          .path(id)
          .asBoolean()
      );
    }
    assertFalse(course.progress().has("reality"));
  }
}
