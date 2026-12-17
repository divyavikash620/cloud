#include "engine.hpp"
#include <algorithm>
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
  require(j.is_object() && j.contains("version") && j.contains("policy") &&
              j.contains("servers") &&
              (j.contains("traffic") != j.contains("arrivals")),
          "Expected version, policy, servers and one workload");
  Scenario s;
  s.version = number(j.at("version"), 1, 2, "version");
  require(j.size() == (s.version == 1 ? 4 : 7),
          "Unexpected or missing fields for this scenario version");
  auto &policy = j.at("policy");
  if (policy == "weighted")
    s.policy = Policy::Weighted;
  else if (s.version == 2 && policy == "leastOutstanding")
    s.policy = Policy::LeastOutstanding;
  else
    require(policy == "roundRobin",
            "Unsupported routing policy for this version");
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
  if (s.version == 2) {
    require(j.contains("observationEndMs") && j.contains("healthChecks") &&
                j.contains("faults"),
            "Version 2 requires observationEndMs, healthChecks and faults");
    s.end = number(j.at("observationEndMs"), 1, 30000000, "observationEndMs");
    const auto &h = j.at("healthChecks");
    require(
        h.is_object() && h.size() == 4 && h.contains("enabled") &&
            h.at("enabled").is_boolean() && h.contains("intervalMs") &&
            h.contains("failureThreshold") && h.contains("recoveryThreshold"),
        "Expected enabled, intervalMs, failureThreshold and recoveryThreshold");
    s.checks = {h.at("enabled").get<bool>(),
                number(h.at("intervalMs"), 1, 60000, "probe intervalMs"),
                number(h.at("failureThreshold"), 1, 5, "failureThreshold"),
                number(h.at("recoveryThreshold"), 1, 5, "recoveryThreshold")};
    const auto &faults = j.at("faults");
    require(faults.is_array() && faults.size() <= 24,
            "Supply at most 24 faults");
    for (const auto &f : faults) {
      require(f.is_object() && f.size() == 3 && f.contains("timeMs") &&
                  f.contains("serverId") && f.contains("action") &&
                  (f.at("action") == "down" || f.at("action") == "up"),
              "Each fault needs timeMs, serverId and action down or up");
      auto it = std::find_if(
          s.servers.begin(), s.servers.end(),
          [&](const Server &n) { return f.at("serverId") == n.id; });
      require(it != s.servers.end(), "Unknown fault server");
      s.faults.push_back({number(f.at("timeMs"), 0, s.end, "fault timeMs"),
                          int(it - s.servers.begin()), f.at("action") == "up"});
    }
  }
  s.validate();
  return s;
}

// The library may also receive hand-built scenarios, without the JSON parser.
void Scenario::validate() const {
  require(version == 1 || version == 2, "Unsupported version");
  require(policy == Policy::RoundRobin || policy == Policy::Weighted ||
              (version == 2 && policy == Policy::LeastOutstanding),
          "Unsupported policy");
  require(!servers.empty() && servers.size() <= 6 && arrivals.size() <= 500 &&
              std::is_sorted(arrivals.begin(), arrivals.end()) &&
              (arrivals.empty() ||
               (arrivals.front() >= 0 && arrivals.back() <= 30000000)),
          "Invalid workload or topology");
  std::set<std::string> ids;
  static const std::regex validId("[a-zA-Z0-9_-]{1,24}");
  for (const auto &n : servers)
    require(n.service >= 1 && n.service <= 60000 && n.capacity >= 0 &&
                n.capacity <= 500 && n.weight >= 1 && n.weight <= 100 &&
                std::regex_match(n.id, validId) && ids.insert(n.id).second &&
                !n.outstanding() && !n.assigned && !n.completed &&
                !n.rejected && !n.busy && !n.failed && !n.peak && n.eligible &&
                n.up && !n.hits && !n.misses,
            "Expected valid, idle servers with unique IDs");
  if (version == 1) {
    require(!end && faults.empty() && !checks.enabled,
            "Incidents require version 2");
    return;
  }
  require(
      end >= 1 && end <= 30000000 &&
          (arrivals.empty() || end >= arrivals.back()),
      "Observation must include the last arrival and end within 30000000 ms");
  require(checks.interval >= 1 && checks.interval <= 60000 &&
              checks.failure >= 1 && checks.failure <= 5 &&
              checks.recovery >= 1 && checks.recovery <= 5,
          "Invalid health check interval or threshold");
  require(!checks.enabled || end / checks.interval <= 200,
          "At most 200 probe rounds. Increase the interval or shorten "
          "observation.");
  require(faults.size() <= 24, "At most 24 faults");
  int previous = 0;
  std::vector<int> last(servers.size(), -1);
  std::vector<bool> up(servers.size(), true);
  for (auto f : faults) {
    require(f.server >= 0 && f.server < int(servers.size()),
            "Unknown fault server");
    require(f.time >= previous && f.time <= end && last[f.server] != f.time,
            "Order faults within observation and use distinct times for each "
            "server");
    require(f.up != up[f.server],
            "Alternate down and up beginning with down for " +
                servers[f.server].id);
    up[f.server] = f.up;
    previous = last[f.server] = f.time;
  }
}
} // namespace forge
