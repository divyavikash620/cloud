#pragma once
#include <chrono>
#include <deque>
#include <nlohmann/json.hpp>
#include <queue>
namespace forge {
using Json = nlohmann::json;
struct Request {
  int id, arrival;
};
using RequestQueue = std::deque<Request>;
struct Server {
  std::string id;
  int service, capacity, weight;
  RequestQueue waiting{};
  bool processing = false;
  int assigned = 0, completed = 0, rejected = 0, busy = 0, peak = 0;
};
using InfrastructureGraph = std::vector<Server>;
struct Scenario {
  InfrastructureGraph servers;
  std::vector<int> arrivals;
  bool weighted = false;
  static Scenario parse(const Json &);
};
struct SimulationClock {
  int now = 0;
};
struct Event {
  int time, server, order;
  Request request;
  // Completions (server >= 0) precede arrivals.
  auto key() const { return std::tuple(time, server < 0, order); }
  bool operator>(const Event &other) const { return key() > other.key(); }
};
using EventScheduler =
    std::priority_queue<Event, std::vector<Event>, std::greater<Event>>;
struct LoadBalancingStrategy {
  virtual int select(const InfrastructureGraph &) = 0;
  virtual ~LoadBalancingStrategy() = default;
};
struct RoundRobin : LoadBalancingStrategy {
  int cursor = 0;
  int select(const InfrastructureGraph &g) override {
    return cursor++ % g.size();
  }
};
struct SmoothWeighted : LoadBalancingStrategy {
  std::vector<int> scores;
  int select(const InfrastructureGraph &) override;
};
struct LoadBalancer {
  RoundRobin rr;
  SmoothWeighted smooth;
  LoadBalancingStrategy &strategy(bool weighted) {
    if (weighted)
      return smooth;
    return rr;
  }
};
struct MetricsCollector {
  std::vector<int> latency;
  Json result(const Scenario &, int);
};
struct TraceRecorder {
  Json events = Json::array();
  void add(int time, const char *type, Request r,
           const Server *server = nullptr);
};
class SimulationEngine {
public:
  Json run(Scenario scenario) const;
};
} // namespace forge
