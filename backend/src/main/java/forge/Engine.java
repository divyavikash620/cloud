package forge;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class Engine {

  static final String VERSION = "0.3.0";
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
    TraceAudit.validate(scenario);
    if (!slots.tryAcquire()) throw new Failure(
      429,
      "Both simulation slots are occupied"
    );
    try {
      byte[] bytes = json.writeValueAsBytes(scenario);
      if (bytes.length > 32768) throw new Failure(413, "Scenario too large");
      var result =
        scenario.path("version").asInt() == 2
          ? processes.runIncident(path, bytes)
          : processes.run(List.of(path), bytes, 5);
      JsonNode data = json.readTree(result.out());
      if (result.exit() == 2 && data.has("message")) throw new Failure(
        400,
        data.path("message").asText()
      );
      if (
        result.exit() != 0 ||
        !VERSION.equals(data.path("engineVersion").asText()) ||
        !TraceAudit.matches(scenario, data)
      ) throw new IOException();
      return data;
    } catch (IOException e) {
      throw new Failure(
        502,
        "Invalid engine response. Rebuild CloudForge engine 0.3.0."
      );
    } finally {
      slots.release();
    }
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
