package forge;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.util.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.filter.OncePerRequestFilter;

@SpringBootApplication
public class App {

  public static void main(String[] args) {
    SpringApplication.run(App.class, args);
  }
}

class Failure extends RuntimeException {

  final int status;

  Failure(int status, String message) {
    super(message);
    this.status = status;
  }
}

@RestControllerAdvice
class Errors {

  @ExceptionHandler(Failure.class)
  ResponseEntity<?> failure(Failure ex) {
    return ResponseEntity.status(ex.status).body(
      Map.of("message", ex.getMessage(), "status", ex.status)
    );
  }

  @ExceptionHandler(
    org.springframework.http.converter.HttpMessageNotReadableException.class
  )
  ResponseEntity<?> malformed() {
    return failure(new Failure(400, "Malformed request JSON"));
  }

  @ExceptionHandler(IOException.class)
  ResponseEntity<?> storage() {
    return failure(
      new Failure(
        500,
        "Unable to access local storage. Check permissions and free space."
      )
    );
  }
}

@Component
class LocalOnly extends OncePerRequestFilter {

  final String csrf = UUID.randomUUID().toString();

  protected void doFilterInternal(
    HttpServletRequest r,
    HttpServletResponse s,
    FilterChain chain
  ) throws IOException, ServletException {
    String host = r.getHeader("Host"),
      origin = r.getHeader("Origin");
    s.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; base-uri 'none'"
    );
    s.setHeader("X-Content-Type-Options", "nosniff");
    s.setHeader("Cache-Control", "no-store");
    boolean write = !Set.of("GET", "HEAD").contains(r.getMethod());
    int code = 0;
    if (
      !(("127.0.0.1:" + r.getLocalPort()).equals(host) ||
        ("localhost:" + r.getLocalPort()).equals(host)) ||
      (origin != null && !origin.equals("http://" + host)) ||
      (write && !csrf.equals(r.getHeader("X-Forge-Token")))
    ) code = 403;
    else if (
      write &&
      (r.getContentLengthLong() > 32768 ||
        r.getHeader("Transfer-Encoding") != null)
    ) code = 413;
    if (code != 0) {
      s.setStatus(code);
      s.setContentType("application/json");
      s
        .getWriter()
        .write(
          "{\"message\":\"" +
            (code == 403
              ? "Local request rejected. Reload the page."
              : "Use a fixed request length up to 32 KiB") +
            "\"}"
        );
      return;
    }
    chain.doFilter(r, s);
  }
}
