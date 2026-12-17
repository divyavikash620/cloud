package forge;

import java.util.*;

/** A single, ordered measurement cycle. Only successful worker operations call these methods. */
final class LabEvidence {

  static final class Phase {

    public long a, b, transportErrors, httpErrors, other;
    public List<Docker.Sample> latest = List.of();

    void record(List<Docker.Sample> samples) {
      latest = List.copyOf(samples);
      for (var sample : samples) {
        if (sample.status() <= 0) transportErrors++;
        else if (sample.status() != 200) httpErrors++;
        else if (sample.body().equals("backend-a")) a++;
        else if (sample.body().equals("backend-b")) b++;
        else other++;
      }
    }
  }

  public Phase baseline = new Phase(),
    degraded = new Phase(),
    recovery = new Phase();
  public long stopAt, restartAt;
  public boolean repeat;

  boolean baselineReady() {
    return baseline.a > 0 && baseline.b > 0;
  }

  boolean failedOver() {
    return stopAt > 0 && baselineReady() && degraded.a > 0;
  }

  boolean complete() {
    return !repeat && failedOver() && restartAt > 0 && recovery.b > 0;
  }

  void stopped(long checked) {
    stopAt = checked;
    restartAt = 0;
    degraded = new Phase();
    recovery = new Phase();
  }

  void restarted(long checked) {
    restartAt = checked;
    // A premature restart cannot retroactively turn later responses into a baseline.
    repeat = !failedOver();
  }

  void observe(boolean stopped, List<Docker.Sample> samples) {
    if (stopped) degraded.record(samples);
    else if (restartAt > 0) recovery.record(samples);
    else baseline.record(samples);
  }
}
