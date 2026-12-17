#pragma once
#include <deque>
#include <nlohmann/json.hpp>
#include <queue>
namespace forge {
using Json = nlohmann::json;
struct Request {
  int id = 0, arrival = 0;
};
enum class Policy { RoundRobin, Weighted, LeastOutstanding };
struct Server {
  std::string id;
  int service, capacity, weight;
  std::deque<Request> waiting{};
  Request active{};
  int started = 0;
  bool up = true, eligible = true;
  int misses = 0, hits = 0;
  int assigned = 0, completed = 0, rejected = 0, failed = 0, busy = 0, peak = 0;
  int outstanding() const { return int(waiting.size()) + (active.id != 0); }
};
struct Fault {
  int time, server;
  bool up;
};
struct Probes {
  bool enabled = false;
  int interval = 1, failure = 1, recovery = 1;
};
struct Scenario {
  std::vector<Server> servers;
  std::vector<int> arrivals;
  Policy policy = Policy::RoundRobin;
  int version = 1, end = 0;
  std::vector<Fault> faults;
  Probes checks;
  static Scenario parse(const Json &);
  void validate() const;
};
// The enum order is the wire contract's tie-break, followed by insertion order.
enum class Kind { Finish, Change, ProbeRound, Arrival };
struct Event {
  int time;
  Kind kind;
  int order, target;
  Request request{};
  auto key() const { return std::tuple(time, kind, order); }
  bool operator>(const Event &other) const { return key() > other.key(); }
};
using EventScheduler =
    std::priority_queue<Event, std::vector<Event>, std::greater<Event>>;
class SimulationEngine {
public:
  Json run(Scenario scenario) const;
};
} // namespace forge
