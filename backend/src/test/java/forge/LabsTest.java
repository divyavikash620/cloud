package forge;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import java.nio.file.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;

class LabsTest {

  @Test
  void allowlist() {
    var s = new Labs.Session();
    s.lab = "first";
    s.state = "READY";
    assertDoesNotThrow(() -> Labs.validate(s, new Labs.Action("send", 10)));
    for (String action : new String[] { "exec", "stop-b", "send", "remove" })
      assertThrows(Failure.class, () ->
        Labs.validate(s, new Labs.Action(action, 11))
      );
    assertDoesNotThrow(() -> Labs.validate(s, new Labs.Action("status", 0)));
    assertThrows(Failure.class, () ->
      Labs.validate(s, new Labs.Action("reset", 5))
    );
    s.lab = "balance";
    assertDoesNotThrow(() -> Labs.validate(s, new Labs.Action("stop-b", 0)));
    assertThrows(Failure.class, () ->
      Labs.validate(s, new Labs.Action("start-b", 0))
    );
  }

  @Test
  void rejectedDockerAndRecovery(@TempDir Path dir) throws Exception {
    var json = new ObjectMapper();
    var store = new FilesStore(dir.toString(), json);
    var unavailable = new Docker(new Processes()) {
      @Override
      String problem() {
        return "disabled";
      }
    };
    var labs = new Labs(unavailable, store, json);
    assertThrows(Failure.class, () -> labs.start("alien"));
    var session = labs.start("first");
    assertEquals("ERROR", await(labs, session.id).state);
    assertEquals(
      "INTERRUPTED",
      new Labs(unavailable, store, json).get(session.id).state
    );
  }

  @Test
  void damagedMetadataNeverSelectsAnArbitraryProject(@TempDir Path dir)
    throws Exception {
    var json = new ObjectMapper();
    var store = new FilesStore(dir.toString(), json);
    store.write(
      "lab-invalid",
      json.createObjectNode().put("lab", "balance").put("id", "invalid")
    );
    var labs = new Labs(new Docker(new Processes()), store, json);
    assertThrows(Failure.class, labs::list);
    assertThrows(Failure.class, () -> labs.start("first"));
  }

  @Test
  void capabilityDiagnostics() {
    class Stub extends Processes {

      String server = "linux 29.0.0",
        compose = "2.40.3";

      @Override
      Output run(java.util.List<String> command, byte[] in, int timeout) {
        if (command.contains("inspect")) return new Output(
          0,
          "unix:///var/run/docker.sock",
          ""
        );
        if (command.contains("compose")) return new Output(0, compose, "");
        return server.isEmpty()
          ? new Output(1, "", "Cannot connect to daemon")
          : new Output(0, server, "");
      }
    }
    var cli = new Stub();
    var d = new Docker(cli);
    assertEquals("", d.problem());
    cli.compose = "2.1.0";
    assertTrue(d.problem().contains("Compose"));
    cli.server = "windows 29.0.0";
    assertTrue(d.problem().contains("Linux"));
    cli.server = "";
    assertTrue(d.problem().contains("daemon"));
  }

  @Test
  void cleanupRetryAfterFailure(@TempDir Path dir) throws Exception {
    var json = new ObjectMapper();
    var store = new FilesStore(dir.toString(), json);
    class Flaky extends Docker {

      boolean disconnected = true;

      Flaky() {
        super(new Processes());
      }

      @Override
      String problem() {
        return disconnected ? "daemon offline" : "";
      }

      @Override
      String compose(Labs.Session s, String... args) {
        assertEquals("down", args[0]);
        return "";
      }

      @Override
      void verifyRemoval(Labs.Session s) {}
    }
    var docker = new Flaky();
    var labs = new Labs(docker, store, json);
    String id = labs.start("first").id;
    assertEquals("ERROR", await(labs, id).state);
    labs.delete(id);
    assertEquals("ERROR", await(labs, id).state);
    assertEquals(1, store.keys("lab-").size());
    docker.disconnected = false;
    labs.delete(id);
    assertEquals("REMOVED", await(labs, id).state);
    assertTrue(store.keys("lab-").isEmpty());
  }

  private Labs.Session await(Labs labs, String id) throws Exception {
    for (int i = 0; i < 800; i++) {
      var s = labs.get(id);
      if (
        !java.util.Set.of("STARTING", "WORKING", "REMOVING").contains(s.state)
      ) return s;
      Thread.sleep(250);
    }
    throw new AssertionError("Docker timeout");
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "TEST_DOCKER", matches = "1")
  void realLabs(@TempDir Path dir) throws Exception {
    var json = new ObjectMapper();
    var store = new FilesStore(dir.toString(), json);
    var docker = new Docker(new Processes());
    assertEquals("", docker.problem());
    var labs = new Labs(docker, store, json);
    for (String template : new String[] { "first", "balance" }) {
      var s = labs.start(template);
      String id = s.id;
      try {
        s = await(labs, id);
        assertEquals("READY", s.state, s.error);
        labs.action(id, new Labs.Action("send", 4));
        s = await(labs, id);
        assertTrue(s.sawA, s.error + " " + s.samples);
        var identity = store.read("lab-" + id);
        assertEquals(
          json.createObjectNode().put("id", id).put("lab", template),
          identity
        );
        if (template.equals("first")) {
          var before = s;
          labs = new Labs(docker, store, json);
          var interrupted = labs.get(id);
          assertEquals("INTERRUPTED", interrupted.state);
          assertFalse(interrupted.sawA);
          labs.action(id, new Labs.Action("status", 0));
          assertEquals("READY", await(labs, id).state);
          docker.compose(before, "stop", "-t", "1", "a");
          var observed = labs.get(id);
          assertEquals("ERROR", observed.state);
          assertTrue(observed.containers.isEmpty());
          assertFalse(observed.error.isBlank());
        }
        if (template.equals("balance")) {
          assertTrue(s.sawB);
          labs.action(id, new Labs.Action("stop-b", 0));
          assertEquals("DEGRADED", await(labs, id).state);
          Thread.sleep(1100);
          labs.action(id, new Labs.Action("send", 4));
          s = await(labs, id);
          assertTrue(s.failedOver, s.error);
          labs.action(id, new Labs.Action("start-b", 0));
          assertEquals("READY", await(labs, id).state);
          Thread.sleep(2500);
          labs.action(id, new Labs.Action("send", 6));
          s = await(labs, id);
          assertTrue(s.recovered, s.error + " " + s.samples);
        }
        labs.action(id, new Labs.Action("reset", 0));
        assertEquals("READY", await(labs, id).state);
      } finally {
        await(labs, id);
        labs.delete(id);
        labs.delete(id);
        var end = await(labs, id);
        assertEquals("REMOVED", labs.delete(id).state);
        assertEquals("REMOVED", end.state, end.error);
        assertEquals("", docker.compose(end, "ps", "-a", "-q"));
        assertTrue(store.keys("lab-").isEmpty());
      }
    }
  }
}
