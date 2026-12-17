#include "engine.hpp"
#include <climits>
#include <iostream>
#include <numeric>
#include <random>
using namespace forge;
namespace {
void check(bool ok, int trial, const char *field) {
  if (!ok)
    throw std::runtime_error("Randomized trial " + std::to_string(trial) +
                             ": " + field);
}
// Independent workload oracle: a list of finish times per worker, no scheduler.
// Smooth routing can be expressed as ideal share minus actual assignments.
void verify(const Scenario &s, int trial) {
  const SimulationEngine engine;
  auto result = engine.run(s);
  check(result == engine.run(s), trial, "repeatability");
  auto &metrics = result.at("metrics");
  int total = 0;
  for (auto &node : s.servers)
    total += s.policy == Policy::Weighted ? node.weight : 1;
  struct Worker {
    std::deque<int> ends;
    int assigned = 0, rejected = 0, peak = 0;
  };
  std::vector<Worker> workers(s.servers.size());
  std::vector<int> latency;
  int end = 0, request = 0, rejected = 0, peak = 0;
  for (int time : s.arrivals) {
    ++request;
    int winner = 0, best = INT_MIN;
    for (size_t j = 0; j < workers.size(); j++) {
      int deficit =
          request * (s.policy == Policy::Weighted ? s.servers[j].weight : 1) -
          workers[j].assigned * total;
      if (deficit > best) {
        winner = j;
        best = deficit;
      }
    }
    auto &w = workers[winner];
    const auto &n = s.servers[winner];
    ++w.assigned;
    while (!w.ends.empty() && w.ends.front() <= time)
      w.ends.pop_front();
    if (w.ends.size() > static_cast<size_t>(n.capacity)) {
      ++w.rejected;
      ++rejected;
      continue;
    }
    w.peak = std::max(w.peak, int(w.ends.size()));
    peak = std::max(peak, w.peak);
    int finish = (w.ends.empty() ? time : w.ends.back()) + n.service;
    w.ends.push_back(finish);
    end = std::max(finish, end);
    latency.push_back(finish - time);
  }
  std::sort(latency.begin(), latency.end());
  auto count = latency.size();
  check(metrics["completed"] == count && metrics["arrived"] == request &&
            metrics["rejected"] == rejected && metrics["durationMs"] == end &&
            metrics["maxQueue"] == peak,
        trial, "totals");
  if (count) {
    check(metrics["avgLatencyMs"] ==
                  std::accumulate(latency.begin(), latency.end(), 0.) / count &&
              metrics["p95Ms"] == latency[count - count / 20 - 1] &&
              metrics["throughputRps"] == 1000. * count / end,
          trial, "rates");
  } else
    check(metrics["avgLatencyMs"].is_null() && metrics["p95Ms"].is_null() &&
              metrics["throughputRps"].is_null(),
          trial, "empty");
  for (size_t j = 0; j < workers.size(); j++) {
    const auto &w = workers[j];
    auto &m = metrics["servers"][j];
    int busy = (w.assigned - w.rejected) * s.servers[j].service;
    check(m["assigned"] == w.assigned && m["rejected"] == w.rejected &&
              m["busyMs"] == busy && m["maxQueue"] == w.peak &&
              (end ? m["utilization"] == double(busy) / end
                   : m["utilization"].is_null()),
          trial, "server metrics");
  }
}
} // namespace
int main() {
  std::mt19937 rng(0xC10DF0);
  for (int trial = 0; trial < 160; trial++) {
    Scenario s;
    s.policy = trial % 2 ? Policy::Weighted : Policy::RoundRobin;
    int workers = 1 + rng() % 6;
    for (int j = 0; j < workers; j++)
      s.servers.push_back({"n" + std::to_string(j), 1 + int(rng() % 32),
                           int(rng() % 6), 1 + int(rng() % 100)});
    int count = trial < 2 ? 0 : rng() % 90, time = 0;
    for (int j = 0; j < count; j++) {
      time += trial % 5 ? rng() % 7 : 0;
      s.arrivals.push_back(time);
    }
    verify(s, trial);
  }
  std::cout << "160 fixed-seed workloads passed\n";
}
