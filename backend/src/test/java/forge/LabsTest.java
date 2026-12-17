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
        var end = await(labs, id);
        assertEquals("REMOVED", end.state, end.error);
        assertEquals("", docker.compose(end, "ps", "-a", "-q"));
        assertTrue(store.keys("lab-").isEmpty());
      }
    }
  }
}
