package forge;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

final class History {

  static final int LIMIT = 20;
  // Break same-millisecond ties without trusting timestamps from local files.
  private static final AtomicLong lastSave = new AtomicLong();
  private static final Pattern MANAGED = Pattern.compile(
    "run-[0-9]{13}-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}"
  );

  static List<String> keys(Store store) throws IOException {
    return store
      .keys("run-")
      .stream()
      .filter(s -> MANAGED.matcher(s).matches())
      .toList();
  }

  static JsonNode find(Store store, String id) throws IOException {
    String key = "run-" + id;
    if (!MANAGED.matcher(key).matches()) throw new Failure(
      400,
      "Invalid experiment identifier."
    );
    var r = store.read(key);
    if (r.isMissingNode()) throw new Failure(
      404,
      "Experiment missing or expired. Refresh history or run the scenario again."
    );
    if (
      !id.equals(r.path("id").textValue()) ||
      !TraceAudit.matches(r.path("scenario"), r.path("result"))
    ) throw new Failure(
      422,
      "Cannot replay " +
        key +
        ".json. Restore a valid copy or move this file aside."
    );
    return r;
  }

  record Listing(ArrayNode rows, int skipped) {}

  static Listing list(Store store, ObjectMapper json) throws IOException {
    var rows = json.createArrayNode();
    int skipped = 0;
    synchronized (store) {
      for (String key : keys(store).stream().limit(LIMIT).toList()) {
        try {
          var r = find(store, key.substring(4));
          var row = rows.addObject();
          row
            .put("id", r.get("id").asText())
            .put("policy", r.at("/scenario/policy").asText());
          row.set("summary", r.at("/result/metrics"));
        } catch (Failure | IOException e) {
          skipped++;
        }
      }
    }
    return new Listing(rows, skipped);
  }

  static void save(Store store, ObjectNode record) throws IOException {
    synchronized (store) {
      var keys = keys(store);
      long now = lastSave.updateAndGet(previous ->
        Math.max(System.currentTimeMillis(), previous + 1)
      );
      String id = now + "-" + UUID.randomUUID();
      record.put("id", id);
      store.write("run-" + id, record);
      for (String key : keys.stream().skip(LIMIT - 1).toList())
        store.remove(key);
    }
  }
}
