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
      String reason = detail.toLowerCase(Locale.ROOT);
      if (reason.contains("permission denied")) throw new Failure(
        503,
        "Docker socket access denied. Check permissions for your user and restart your login session."
      );
      if (
        reason.contains("cannot connect") ||
        reason.contains("is the docker daemon running") ||
        reason.contains("connection refused")
      ) throw new Failure(
        503,
        "Docker daemon unreachable. Start Docker Desktop or Engine and check WSL integration."
      );
      if (
        reason.contains("unknown command") ||
        reason.contains("not a docker command")
      ) throw new Failure(
        503,
        "Install the Docker Compose v2 plugin, then recheck availability."
      );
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
      String server = call(
        4,
        List.of("version", "--format", "{{.Server.Os}} {{.Server.Version}}")
      );
      if (
        !server.matches("linux [0-9].*")
      ) return "A local Linux container engine is required. Switch Docker Desktop to Linux containers.";
      String version = call(3, List.of("compose", "version", "--short"));
      if (
        !version.matches(
          "v?(?:2[.](?:[2-9][0-9]|[1-9][0-9]{2,})|[3-9][.][0-9]+)[.].+"
        )
      ) return "Install Docker Compose v2.20 or newer with support for up --wait.";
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
    return call(
      switch (args[0]) {
        case "up" -> 90;
        case "ps", "port" -> 5;
        default -> 20;
      },
      cmd
    );
  }

  void verifyRemoval(Labs.Session s) {
    String filter = "label=com.docker.compose.project=cf-" + s.id;
    if (
      !call(5, List.of("ps", "-aq", "--filter", filter)).isEmpty() ||
      !call(5, List.of("network", "ls", "-q", "--filter", filter)).isEmpty()
    ) throw new Failure(
      502,
      "Project resources still exist. Retry Stop & remove after Docker settles."
    );
  }

  String endpoint(Labs.Session s) {
    String address = compose(
      s,
      "port",
      s.lab.equals("first") ? "a" : "gateway",
      "8080"
    );
    if (!address.matches("127[.]0[.]0[.]1:[0-9]{1,5}")) throw new Failure(
      502,
      "Lab port is missing or not bound to loopback. Reset this lab."
    );
    int port = Integer.parseInt(address.substring(address.indexOf(':') + 1));
    if (port < 1 || port > 65535) throw new Failure(502, "Invalid lab port.");
    // Do not inject an extra HTTP request into the learner's measurements.
    try (var socket = new Socket()) {
      socket.connect(new InetSocketAddress("127.0.0.1", port), 750);
    } catch (IOException ex) {
      throw new Failure(
        502,
        "Lab port is unreachable. Refresh status or reset this lab."
      );
    }
    return address;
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
