package forge;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.nio.file.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;

class CampaignTest {

  @Test
  void lockedAndForged(@TempDir Path dir) throws Exception {
    var json = new ObjectMapper();
    var store = new FilesStore(dir.toString(), json);
    var c = new Campaign(
      store,
      json,
      new Labs(new Docker(new Processes()), store, json)
    );
    var body = json.createObjectNode().put("run", "x");
    assertThrows(Failure.class, () -> c.validate("alpha", body));
    var level = c.campaign().at("/levels/0");
    var scenario = level.get("initial").deepCopy();
    ((ObjectNode) scenario.at("/servers/0")).put("serviceMs", 1);
    assertThrows(Failure.class, () ->
      Campaign.check(
        level,
        scenario,
        json.createObjectNode().put("completed", 1)
      )
    );
  }
}
