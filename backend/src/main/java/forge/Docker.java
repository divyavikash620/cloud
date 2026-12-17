package forge;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.stereotype.Component;

@Component
class Docker {

  private final Processes processes;

  Docker(Processes processes) {
    this.processes = processes;
  }

  private String call(int timeout, List<String> args) {
    var command = new ArrayList<>(List.of("docker", "--context", "default"));
    command.addAll(args);
    var result = processes.run(command, new byte[0], timeout);
    if (result.exit() != 0) {
      String detail = result.err().strip();
      throw new Failure(
        503,
        "Docker failed. " + detail.substring(0, Math.min(detail.length(), 400))
      );
    }
    return result.out().strip();
  }

  String problem() {
    if (
      Boolean.getBoolean("cloudforge.disableDocker")
    ) return "Docker disabled by the operator.";
    try {
      String host = call(
        3,
        List.of(
          "context",
          "inspect",
          "default",
          "--format",
          "{{.Endpoints.docker.Host}}"
        )
      );
      if (
        !Set.of(
          "unix:///var/run/docker.sock",
          "npipe:////./pipe/docker_engine"
        ).contains(host)
      ) return "Unsupported Docker endpoint";
      call(4, List.of("version", "--format", "{{.Server.Version}}"));
      call(3, List.of("compose", "version", "--short"));
      return "";
    } catch (Failure ex) {
      return ex.getMessage();
    }
  }

  String compose(Labs.Session s, String... args) {
    if (
      !Labs.TEMPLATES.contains(s.lab) ||
      !UUID.fromString(s.id).toString().equals(s.id)
    ) throw new Failure(400, "Bad session");
    var cmd = new ArrayList<>(
      List.of(
        "compose",
        "--project-name",
        "cf-" + s.id,
        "-f",
        "../labs/" + s.lab + ".yaml"
      )
    );
    cmd.addAll(List.of(args));
    return call(90, cmd);
  }

  record Sample(int status, String body, double ms) {}

  Sample request(String address) {
    if (!address.matches("127[.]0[.]0[.]1:[0-9]{1,5}")) throw new Failure(
      502,
      "Expected a loopback port"
    );
    long start = System.nanoTime();
    HttpURLConnection conn = null;
    try {
      conn = (HttpURLConnection) URI.create("http://" + address + "/")
        .toURL()
        .openConnection(Proxy.NO_PROXY);
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(1000);
      conn.setReadTimeout(2000);
      int status = conn.getResponseCode();
      try (
        var input =
          status >= 400 ? conn.getErrorStream() : conn.getInputStream()
      ) {
        String text =
          input == null
            ? ""
            : new String(input.readNBytes(256), StandardCharsets.UTF_8);
        return new Sample(status, text, (System.nanoTime() - start) / 1e6);
      }
    } catch (IOException ex) {
      return new Sample(
        0,
        ex.getClass().getSimpleName(),
        (System.nanoTime() - start) / 1e6
      );
    } finally {
      if (conn != null) conn.disconnect();
    }
  }
}
