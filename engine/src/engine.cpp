#include "engine.hpp"
#include <algorithm>
#include <chrono>
#include <numeric>

namespace forge {
namespace {
struct Router {
  int cursor = 0;
  std::array<int, 6> scores{};
  int select(const Scenario &s) {
    int chosen = -1, total = 0, count = s.servers.size();
    for (int j = 0; j < count; ++j) {
      int i = s.policy == Policy::RoundRobin ? (cursor + j) % count : j;
      const auto &n = s.servers[i];
      if (!n.eligible)
        continue;
      switch (s.policy) {
      case Policy::RoundRobin:
        cursor = (i + 1) % count;
        return i;
      case Policy::Weighted:
        scores[i] += n.weight;
        total += n.weight;
        if (chosen < 0 || scores[i] > scores[chosen])
          chosen = i;
        break;
      case Policy::LeastOutstanding:
        if (chosen < 0 || n.outstanding() < s.servers[chosen].outstanding())
          chosen = i;
      }
    }
    if (s.policy == Policy::Weighted && chosen >= 0)
      scores[chosen] -= total;
    return chosen;
  }
};

enum class State {
  Pending,
  Routed,
  Waiting,
  Processing,
  Completed,
  Rejected,
  Failed
};
class Run {
  Scenario &s;
  EventScheduler future;
  Router router;
  int now = 0, serial = 0, lastTerminal = 0;
  std::vector<State> states;
  std::vector<int> latency;
  Json events = Json::array();
  Json failures = {{"NO_HEALTHY_SERVER", 0},
                   {"SERVER_UNAVAILABLE", 0},
                   {"IN_FLIGHT_INTERRUPTED", 0},
                   {"QUEUE_LOST", 0}};

  void emit(const char *type, const Server *n, Json payload, int id = 0) {
    if (events.size() >= (s.version == 1 ? 2500 : 5000))
      throw std::length_error("Event limit exceeded");
    events.push_back({{"seq", events.size()},
                      {"timeMs", now},
                      {"type", type},
                      {"server", n ? Json(n->id) : Json(nullptr)},
                      {"request", id ? Json(id) : Json(nullptr)},
                      {"payload", std::move(payload)}});
  }
  void record(const char *type, Request r, const Server *n = nullptr,
              const char *reason = nullptr) {
    Json payload = {
        {"arrivalMs", r.arrival},
        {"queueDepth", n ? Json(n->waiting.size()) : Json(nullptr)}};
    if (reason)
      payload["reason"] = reason;
    emit(type, n, std::move(payload), r.id);
  }
  void transition(Request r, State from, State to) {
    if (states.at(r.id) != from || r.arrival > now)
      throw std::logic_error("Invalid request lifecycle");
    states[r.id] = to;
    if (to == State::Completed || to == State::Rejected || to == State::Failed)
      lastTerminal = now;
  }
  void fail(Request r, State from, const char *reason, Server *n = nullptr) {
    transition(r, from, State::Failed);
    ++failures.at(reason).get_ref<Json::number_integer_t &>();
    if (n)
      ++n->failed;
    record("REQUEST_FAILED", r, n, reason);
  }
  void start(int i, Request r, State from) {
    auto &n = s.servers[i];
    if (n.active.id || !n.up || now + n.service > 60000000)
      throw std::logic_error("Invalid service start");
    transition(r, from, State::Processing);
    n.active = r;
    n.started = now;
    record("SERVICE_STARTED", r, &n);
    future.push({now + n.service, Kind::Finish, serial++, i, r});
  }
  void finish(int i, Request r) {
    auto &n = s.servers[i];
    // A crashed request's scheduled finish can outlive a recovery and a new
    // start.
    if (n.active.id != r.id) {
      if (states.at(r.id) != State::Failed)
        throw std::logic_error("Unowned completion");
      return;
    }
    transition(r, State::Processing, State::Completed);
    n.active = {};
    n.busy += n.service;
    ++n.completed;
    latency.push_back(now - r.arrival);
    record("SERVICE_COMPLETED", r, &n);
    if (!n.waiting.empty()) {
      auto next = n.waiting.front();
      n.waiting.pop_front();
      start(i, next, State::Waiting);
    }
  }
  void change(const Fault &f) {
    auto &n = s.servers[f.server];
    n.up = f.up;
    emit(n.up ? "SERVER_UP" : "SERVER_DOWN", &n,
         {{"up", n.up}, {"eligible", n.eligible}});
    if (n.up)
      return;
    if (n.active.id) {
      n.busy += now - n.started;
      auto lost = n.active;
      n.active = {};
      fail(lost, State::Processing, "IN_FLIGHT_INTERRUPTED", &n);
    }
    while (!n.waiting.empty()) {
      auto lost = n.waiting.front();
      n.waiting.pop_front();
      fail(lost, State::Waiting, "QUEUE_LOST", &n);
    }
  }
  void probe() {
    for (auto &n : s.servers) {
      n.hits = n.up ? std::min(n.hits + 1, s.checks.recovery) : 0;
      n.misses = n.up ? 0 : std::min(n.misses + 1, s.checks.failure);
      emit("HEALTH_PROBE", &n,
           {{"up", n.up},
            {"eligible", n.eligible},
            {"successes", n.hits},
            {"failures", n.misses}});
      if (n.up != n.eligible &&
          (n.hits == s.checks.recovery || n.misses == s.checks.failure)) {
        n.eligible = n.up;
        router.scores.fill(0);
        emit("HEALTH_CHANGED", &n,
             {{"previous", !n.eligible}, {"eligible", n.eligible}});
      }
    }
  }
  void arrive(Request r) {
    record("REQUEST_ARRIVED", r);
    int target = router.select(s);
    if (target < 0)
      return fail(r, State::Pending, "NO_HEALTHY_SERVER");
    auto &n = s.servers[target];
    ++n.assigned;
    transition(r, State::Pending, State::Routed);
    record("REQUEST_ROUTED", r, &n);
    if (!n.up)
      return fail(r, State::Routed, "SERVER_UNAVAILABLE", &n);
    if (!n.active.id)
      return start(target, r, State::Routed);
    if (int(n.waiting.size()) == n.capacity) {
      ++n.rejected;
      transition(r, State::Routed, State::Rejected);
      record("REQUEST_REJECTED", r, &n);
    } else {
      n.waiting.push_back(r);
      n.peak = std::max(n.peak, int(n.waiting.size()));
      transition(r, State::Routed, State::Waiting);
      record("REQUEST_QUEUED", r, &n);
    }
  }
  Json metrics() {
    int end = std::max(lastTerminal, s.end);
    Json nodes = Json::array();
    int completed = 0, rejected = 0, peak = 0,
        failed = failures.at("NO_HEALTHY_SERVER");
    for (const auto &n : s.servers) {
      if (n.outstanding() ||
          n.assigned != n.completed + n.rejected + n.failed ||
          n.busy < n.completed * n.service || n.busy > end ||
          n.peak > n.capacity)
        throw std::logic_error("Invalid final server totals");
      completed += n.completed;
      rejected += n.rejected;
      failed += n.failed;
      peak = std::max(peak, n.peak);
      nodes.push_back(
          {{"id", n.id},
           {"assigned", n.assigned},
           {"completed", n.completed},
           {"rejected", n.rejected},
           {"busyMs", n.busy},
           {"maxQueue", n.peak},
           {"utilization", end ? Json(double(n.busy) / end) : Json(nullptr)}});
      if (s.version == 2)
        nodes.back()["failed"] = n.failed;
    }
    int count = latency.size(), arrived = s.arrivals.size();
    if (count != completed || count + rejected + failed != arrived ||
        std::count(states.begin(), states.end(), State::Failed) != failed)
      throw std::logic_error("Conservation failure");
    std::sort(latency.begin(), latency.end());
    Json m = {
        {"arrived", arrived},
        {"completed", count},
        {"rejected", rejected},
        {"queued", 0},
        {"processing", 0},
        {"servers", nodes},
        {"maxQueue", peak},
        {"durationMs", end},
        {"throughputRps", end ? Json(1000. * count / end) : Json(nullptr)},
        {"avgLatencyMs",
         count ? Json(double(std::accumulate(latency.begin(), latency.end(),
                                             int64_t{0})) /
                      count)
               : Json(nullptr)},
        {"p95Ms",
         count ? Json(latency[(95 * count - 1) / 100]) : Json(nullptr)}};
    if (s.version == 2) {
      m["failed"] = failed;
      m["failureReasons"] = failures;
      m["successRate"] =
          arrived ? Json(double(count) / arrived) : Json(nullptr);
    }
    return m;
  }

public:
  explicit Run(Scenario &input) : s(input), states(input.arrivals.size() + 1) {}
  Json execute() {
    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(3);
    int id = 0;
    for (int t : s.arrivals)
      future.push({t, Kind::Arrival, serial++, -1, {++id, t}});
    for (int i = 0; i < int(s.faults.size()); i++)
      future.push({s.faults[i].time, Kind::Change, serial++, i});
    if (s.checks.enabled)
      for (int t = s.checks.interval; t <= s.end; t += s.checks.interval)
        future.push({t, Kind::ProbeRound, serial++, -1});
    while (!future.empty()) {
      if (std::chrono::steady_clock::now() > deadline)
        throw std::runtime_error("Simulation timeout");
      auto event = future.top();
      future.pop();
      if (event.time < now)
        throw std::logic_error("Clock moved backwards");
      now = event.time;
      switch (event.kind) {
      case Kind::Finish:
        finish(event.target, event.request);
        break;
      case Kind::Change:
        change(s.faults[event.target]);
        break;
      case Kind::ProbeRound:
        probe();
        break;
      case Kind::Arrival:
        arrive(event.request);
        break;
      }
    }
    return {{"version", s.version},
            {"engineVersion", "0.3.0"},
            {"metrics", metrics()},
            {"events", std::move(events)}};
  }
};
} // namespace
Json SimulationEngine::run(Scenario s) const {
  s.validate();
  return Run(s).execute();
}
} // namespace forge
