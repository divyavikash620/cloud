package forge;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

interface Store {
  JsonNode read(String key) throws IOException;
  void write(String key, JsonNode value) throws IOException;
  List<String> keys(String prefix) throws IOException;
  void remove(String key) throws IOException;
}

@Component
class FilesStore implements Store {

  private final Path dir;
  private final ObjectMapper json;

  FilesStore(@Value("${forge.data}") String path, ObjectMapper json)
    throws IOException {
    dir = Files.createDirectories(Path.of(path));
    this.json = json;
  }

  private Path file(String name) {
    if (!name.matches("[a-z0-9-]{1,90}")) throw new Failure(
      400,
      "Invalid record identifier"
    );
    return dir.resolve(name + ".json");
  }

  // Extra room for the incident trace, scenario and envelope only on run records.
  private int limit(String name) {
    return name.startsWith("run-") ? 1638400 : 600000;
  }

  public synchronized JsonNode read(String name) throws IOException {
    Path path = file(name);
    if (
      Files.notExists(path, LinkOption.NOFOLLOW_LINKS)
    ) return MissingNode.getInstance();
    try {
      if (
        Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS) &&
        Files.size(path) <= limit(name)
      ) {
        var record = json.readTree(path.toFile());
        if (
          record.path("version").isInt() &&
          record.get("version").intValue() == 1 &&
          record.path("data").isObject()
        ) return record.get("data");
      }
    } catch (com.fasterxml.jackson.core.JsonProcessingException ignored) {}
    throw new Failure(
      500,
      "Corrupt local record " +
        name +
        ".json. Restore a backup or move it aside."
    );
  }

  public synchronized void write(String name, JsonNode data)
    throws IOException {
    var target = file(name);
    byte[] bytes = json.writeValueAsBytes(Map.of("version", 1, "data", data));
    if (bytes.length > limit(name)) throw new Failure(413, "Record too large");
    Path tmp = Files.createTempFile(dir, "write-", ".tmp");
    try {
      Files.write(tmp, bytes);
      Files.move(
        tmp,
        target,
        StandardCopyOption.ATOMIC_MOVE,
        StandardCopyOption.REPLACE_EXISTING
      );
    } finally {
      Files.deleteIfExists(tmp);
    }
  }

  public synchronized List<String> keys(String prefix) throws IOException {
    try (var files = Files.list(dir)) {
      return files
        .filter(p -> Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS))
        .map(p -> p.getFileName().toString())
        .filter(n -> n.startsWith(prefix) && n.endsWith(".json"))
        .map(n -> n.substring(0, n.length() - 5))
        .sorted(Comparator.reverseOrder())
        .toList();
    }
  }

  public synchronized void remove(String key) throws IOException {
    Files.deleteIfExists(file(key));
  }
}
