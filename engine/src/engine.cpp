#include "engine.hpp"
#include <numeric>
#include <regex>
#include <set>
namespace forge {
namespace {
void require(bool condition, const std::string &reason) {
  if (!condition)
    throw std::invalid_argument(reason);
}
int number(const Json &n, int min, int max, const char *field) {
  require(n.is_number_integer() &&
              (n.is_number_unsigned()
                   ? n.get<uint64_t>() <= static_cast<uint64_t>(max)
                   : n.get<int64_t>() <= max) &&
              n.get<int64_t>() >= min,
          std::string(field) + " must be an integer in " + std::to_string(min) +
              ".." + std::to_string(max));
  return n.get<int>();
}
} // namespace
Scenario Scenario::parse(const Json &j) {
  require(j.is_object() && j.size() == 4 && j.contains("version") &&
              j.contains("policy") && j.contains("servers") &&
              (j.contains("traffic") != j.contains("arrivals")) &&
              number(j.at("version"), 1, 1, "version") == 1,
          "Expected version, policy, servers and one workload");
  Scenario s;
  auto &policy = j.at("policy");
  require(policy == "roundRobin" || policy == "weighted", "Unsupported policy");
  s.weighted = policy == "weighted";
  std::set<std::string> ids;
  auto &nodes = j.at("servers");
  require(nodes.is_array() && nodes.size() >= 1 && nodes.size() <= 6,
          "Supply 1..6 servers");
  for (auto &node : nodes) {
    require(node.is_object() && node.size() == 4 && node.contains("id") &&
                node.at("id").is_string() && node.contains("serviceMs") &&
                node.contains("capacity") && node.contains("weight"),
            "Expected id, serviceMs, capacity and weight");
    auto id = node.at("id").get<std::string>();
    require(id.size() <= 24 &&
                std::regex_match(id, std::regex("[a-zA-Z0-9_-]+")) &&
                ids.insert(id).second,
            "Use unique server IDs of 1..24 letters, numbers, underscores or "
            "hyphens");
    s.servers.push_back({id,
                         number(node.at("serviceMs"), 1, 60000, "serviceMs"),
                         number(node.at("capacity"), 0, 500, "capacity"),
                         number(node.at("weight"), 1, 100, "weight")});
  }
  if (j.contains("traffic")) {
    auto &t = j.at("traffic");
    require(t.is_object() && t.size() == 2 && t.contains("count") &&
                t.contains("intervalMs"),
            "Expected count and intervalMs");
    int count = number(t.at("count"), 0, 500, "count"),
        interval = number(t.at("intervalMs"), 0, 60000, "intervalMs");
    for (int i = 0; i < count; i++)
      s.arrivals.push_back(i * interval);
  } else {
    auto &a = j.at("arrivals");
    require(a.is_array() && a.size() <= 500,
            "Supply at most 500 ordered arrivals");
    for (const auto &x : a) {
      int time = number(x, 0, 30000000, "arrival (ms)");
      require(s.arrivals.empty() || time >= s.arrivals.back(),
              "Arrival times must be in nondecreasing order. Check request " +
                  std::to_string(s.arrivals.size() + 1));
      s.arrivals.push_back(time);
    }
  }
  return s;
}
int SmoothWeighted::select(const InfrastructureGraph &g) {
  scores.resize(g.size());
  int best = 0, total = 0;
  for (int i = 0; i < (int)g.size(); i++) {
    scores[i] += g[i].weight;
    total += g[i].weight;
    if (scores[i] > scores[best])
      best = i;
  }
  scores[best] -= total;
  return best;
}
void TraceRecorder::add(int time, const char *type, Request r,
                        const Server *server) {
  if (events.size() >= 2500)
    throw std::length_error("Event limit exceeded");
  events.push_back({{"seq", events.size()},
                    {"timeMs", time},
                    {"type", type},
                    {"request", r.id},
                    {"server", server ? Json(server->id) : Json(nullptr)},
                    {"payload",
                     {{"arrivalMs", r.arrival},
                      {"queueDepth", server ? Json(server->waiting.size())
                                            : Json(nullptr)}}}});
}
Json MetricsCollector::result(const Scenario &s, int end) {
  Json nodes = Json::array();
  int completed = 0, rejected = 0, queued = 0, processing = 0, peak = 0;
  for (auto &n : s.servers) {
    if (n.assigned != n.completed + n.rejected || n.processing ||
        !n.waiting.empty() || n.busy != n.completed * n.service ||
        n.busy > end || n.peak > n.capacity)
      throw std::logic_error("Server accounting failure: " + n.id);
    completed += n.completed;
    rejected += n.rejected;
    queued += n.waiting.size();
    processing += n.processing;
    peak = std::max(peak, n.peak);
    nodes.push_back(
        {{"id", n.id},
         {"assigned", n.assigned},
         {"completed", n.completed},
         {"rejected", n.rejected},
         {"busyMs", n.busy},
         {"maxQueue", n.peak},
         {"utilization", end ? Json(double(n.busy) / end) : Json(nullptr)}});
  }
  std::sort(latency.begin(), latency.end());
  int count = latency.size();
  if (completed != count ||
      count + rejected + queued + processing != (int)s.arrivals.size())
    throw std::logic_error("Conservation failure");
  return {
      {"arrived", s.arrivals.size()},
      {"completed", count},
      {"rejected", rejected},
      {"queued", queued},
      {"processing", processing},
      {"servers", nodes},
      {"maxQueue", peak},
      {"durationMs", end},
      {"throughputRps", end ? Json(1000. * count / end) : Json(nullptr)},
      {"avgLatencyMs",
       count ? Json(std::accumulate(latency.begin(), latency.end(), 0.) / count)
             : Json(nullptr)},
      {"p95Ms", count ? Json(latency[(95 * count - 1) / 100]) : Json(nullptr)}};
}
Json SimulationEngine::run(Scenario s) const {
  // The public library entry point can also receive a hand-built Scenario.
  require(!s.servers.empty() && s.servers.size() <= 6 &&
              s.arrivals.size() <= 500 &&
              std::is_sorted(s.arrivals.begin(), s.arrivals.end()) &&
              (s.arrivals.empty() ||
               (s.arrivals.front() >= 0 && s.arrivals.back() <= 30000000)),
          "Invalid workload or topology");
  std::set<std::string> ids;
  for (const auto &n : s.servers)
    require(n.service >= 1 && n.service <= 60000 && n.capacity >= 0 &&
                n.capacity <= 500 && n.weight >= 1 && n.weight <= 100 &&
                n.id.size() <= 24 &&
                std::regex_match(n.id, std::regex("[a-zA-Z0-9_-]+")) &&
                ids.insert(n.id).second && !n.processing && n.waiting.empty() &&
                !n.assigned && !n.completed && !n.rejected && !n.busy &&
                !n.peak,
            "Expected valid, idle servers with unique IDs");
  auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(3);
  SimulationClock clock;
  EventScheduler future;
  TraceRecorder trace;
  MetricsCollector metrics;
  LoadBalancer lb;
  auto &strategy = lb.strategy(s.weighted);
  int serial = 0;
  for (int t : s.arrivals) {
    future.push({t, -1, serial, {serial + 1, t}});
    ++serial;
  }
  auto start = [&](int i, Request r) {
    auto &n = s.servers[i];
    if (n.processing || clock.now < r.arrival)
      throw std::logic_error("Invalid service start");
    n.processing = true;
    trace.add(clock.now, "SERVICE_STARTED", r, &n);
    future.push({clock.now + n.service, i, serial++, r});
  };
  while (!future.empty()) {
    if (std::chrono::steady_clock::now() > deadline)
      throw std::runtime_error("Simulation timeout");
    auto [time, i, order, r] = future.top();
    future.pop();
    if (time < clock.now)
      throw std::logic_error("Clock moved backwards");
    clock.now = time;
    if (i >= 0) {
      auto &n = s.servers[i];
      if (!n.processing)
        throw std::logic_error("Completion without active worker");
      n.processing = false;
      ++n.completed;
      n.busy += n.service;
      metrics.latency.push_back(time - r.arrival);
      trace.add(time, "SERVICE_COMPLETED", r, &n);
      if (!n.waiting.empty()) {
        auto next = n.waiting.front();
        n.waiting.pop_front();
        start(i, next);
      }
      continue;
    }
    trace.add(time, "REQUEST_ARRIVED", r);
    int dest = strategy.select(s.servers);
    auto &n = s.servers[dest];
    ++n.assigned;
    trace.add(time, "REQUEST_ROUTED", r, &n);
    if (!n.processing)
      start(dest, r);
    else if ((int)n.waiting.size() < n.capacity) {
      n.waiting.push_back(r);
      n.peak = std::max(n.peak, (int)n.waiting.size());
      trace.add(time, "REQUEST_QUEUED", r, &n);
    } else {
      ++n.rejected;
      trace.add(time, "REQUEST_REJECTED", r, &n);
    }
  }
  return {{"version", 1},
          {"engineVersion", "0.2.0"},
          {"metrics", metrics.result(s, clock.now)},
          {"events", std::move(trace.events)}};
}
} // namespace forge
