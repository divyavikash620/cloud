package forge;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.*;
import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "forge.data=target/test-data")
@AutoConfigureMockMvc
class CoreTest {

  @Autowired
  MockMvc mvc;

  @Autowired
  LocalOnly local;

  @Autowired
  ObjectMapper json;

  @Autowired
  Processes processes;

  @Test
  void securityAndValidation() throws Exception {
    mvc
      .perform(post("/api/v1/simulations").header("Host", "localhost:80"))
      .andExpect(status().isForbidden());
    mvc
      .perform(get("/api/v1/health").header("Host", "evil.test"))
      .andExpect(status().isForbidden());
    mvc
      .perform(
        get("/api/v1/health")
          .header("Host", "localhost:80")
          .header("Origin", "https://evil.test")
      )
      .andExpect(status().isForbidden());
    mvc
      .perform(
        post("/api/v1/simulations")
          .header("Host", "localhost:80")
          .header("X-Forge-Token", local.csrf)
          .contentType("application/json")
          .content("{}")
      )
      .andExpect(status().isBadRequest());
  }

  @Test
  void invalidEngine() {
    var engine = new Engine(
      Path.of(System.getProperty("java.home"), "bin", "java").toString(),
      processes,
      json
    );
    assertFalse(engine.problem().isBlank());
    assertFalse(new Engine("./missing", processes, json).problem().isBlank());
  }

  @Test
  @org.junit.jupiter.api.condition.EnabledOnOs(
    org.junit.jupiter.api.condition.OS.LINUX
  )
  void timeout() {
    assertEquals(
      504,
      assertThrows(Failure.class, () ->
        processes.run(List.of("sleep", "5"), new byte[0], 1)
      ).status
    );
  }

  @Test
  void persistence(@TempDir Path dir) throws Exception {
    var store = new FilesStore(dir.toString(), json);
    var data = json.createObjectNode().put("a", 1);
    store.write("sample", data);
    assertEquals(data, new FilesStore(dir.toString(), json).read("sample"));
    Files.writeString(dir.resolve("sample.json"), "{");
    assertThrows(Failure.class, () -> store.read("sample"));
    assertThrows(Failure.class, () -> store.read("../x"));
  }

  @Test
  @org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable(
    named = "TEST_NATIVE",
    matches = "1"
  )
  void nativeRun() throws Exception {
    mvc
      .perform(
        post("/api/v1/simulations")
          .header("Host", "localhost:80")
          .header("X-Forge-Token", local.csrf)
          .contentType("application/json")
          .content(Files.readAllBytes(Path.of("../scenarios/unequal.json")))
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.result.metrics.completed").value(21));
  }
}
