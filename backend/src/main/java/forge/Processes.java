package forge;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.stereotype.Component;

@Component
class Processes {

  record Output(int exit, String out, String err) {}

  private String read(InputStream stream, int limit) throws IOException {
    try (stream) {
      byte[] b = stream.readNBytes(limit + 1);
      if (b.length > limit) throw new Failure(
        502,
        "Subprocess output limit exceeded"
      );
      return new String(b, StandardCharsets.UTF_8);
    }
  }

  Output run(List<String> command, byte[] input, int seconds) {
    return run(command, input, seconds, 524289);
  }

  Output runIncident(String engine, byte[] input) {
    return run(List.of(engine), input, 5, 1572865);
  }

  private Output run(
    List<String> command,
    byte[] input,
    int seconds,
    int stdoutLimit
  ) {
    ProcessBuilder builder = new ProcessBuilder(command);
    builder
      .environment()
      .keySet()
      .removeIf(k -> k.startsWith("DOCKER_") || k.startsWith("COMPOSE_"));
    Process p;
    try {
      p = builder.start();
    } catch (IOException e) {
      throw new Failure(
        503,
        "Cannot execute " +
          command.getFirst() +
          ". Check installation and permissions."
      );
    }
    try (var threads = Executors.newVirtualThreadPerTaskExecutor()) {
      var out = threads.submit(() -> read(p.getInputStream(), stdoutLimit));
      var err = threads.submit(() -> read(p.getErrorStream(), 65536));
      var writer = threads.submit(() -> {
        try (var in = p.getOutputStream()) {
          in.write(input);
        }
        return null;
      });
      try {
        if (!p.waitFor(seconds, TimeUnit.SECONDS)) throw new Failure(
          504,
          "Timed out running " + command.getFirst()
        );
        if (p.exitValue() == 0) writer.get(1, TimeUnit.SECONDS);
        return new Output(
          p.exitValue(),
          out.get(1, TimeUnit.SECONDS),
          err.get(1, TimeUnit.SECONDS)
        );
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new Failure(503, "Interrupted");
      } catch (ExecutionException | TimeoutException e) {
        throw new Failure(502, "Invalid or excessive subprocess output");
      } finally {
        if (p.isAlive()) {
          p.descendants().forEach(ProcessHandle::destroyForcibly);
          p.destroyForcibly();
        }
      }
    }
  }
}
