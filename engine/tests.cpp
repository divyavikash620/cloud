#include "engine.hpp"
#include <iostream>
using namespace forge;
#define CHECK(condition)                                                       \
  if (!(condition))                                                            \
  throw std::runtime_error(#condition)
int main() {
  EventScheduler q;
  for (auto e : {Event{4, Kind::Arrival, 1, -1}, Event{3, Kind::Arrival, 0, -1},
                 Event{4, Kind::Finish, 3, 0}, Event{4, Kind::Finish, 2, 1}})
    q.push(e);
  for (int order : {0, 2, 3, 1}) {
    CHECK(q.top().order == order);
    q.pop();
  }
  Json j =
      R"({"version":1,"servers":[{"id":"a","serviceMs":10,"capacity":1,"weight":3}],"policy":"roundRobin","arrivals":[0,0,0,10]})"_json;
  auto run = [&] { return SimulationEngine{}.run(Scenario::parse(j)); };
  auto a = run();
  CHECK(a == run());
  auto m = a["metrics"];
  CHECK(m["arrived"] == 4 && m["rejected"] == 1 && m["completed"] == 3 &&
        m["maxQueue"] == 1);
  CHECK(m["avgLatencyMs"] == 50. / 3 && m["p95Ms"] == 20 &&
        m["servers"][0]["utilization"] == 1);
  int active = 0, seq = 0;
  std::deque<int> waiting;
  for (auto &e : a["events"]) {
    CHECK(e["seq"] == seq++);
    int id = e["request"];
    auto t = e["type"];
    if (t == "REQUEST_QUEUED")
      waiting.push_back(id);
    if (t == "SERVICE_STARTED") {
      CHECK(!active);
      active = id;
      if (!waiting.empty()) {
        CHECK(waiting.front() == id);
        waiting.pop_front();
      }
    }
    if (t == "SERVICE_COMPLETED") {
      CHECK(id == active);
      active = 0;
    }
    if (!e["server"].is_null()) {
      CHECK(e["payload"]["queueDepth"] == waiting.size());
    }
  }
  CHECK(!active && waiting.empty());
  j["arrivals"] = Json::array();
  CHECK(run()["metrics"]["throughputRps"].is_null());
  for (auto bad : {Json{{"arrivals", {2, 1}}}, Json{{"version", 2}},
                   Json{{"servers", Json::array()}}, Json{{"policy", "random"}},
                   Json{{"arrivals", {-1}}}}) {
    auto copy = j;
    copy.update(bad);
    try {
      Scenario::parse(copy);
      return 1;
    } catch (const std::invalid_argument &) {
    }
  }
  for (auto bad : {Json{{"id", 42}}, Json{{"id", ""}}, Json{{"serviceMs", 0}},
                   Json{{"serviceMs", 1.5}}, Json{{"capacity", 501}},
                   Json{{"weight", UINT64_MAX}}, Json{{"weight", true}},
                   Json{{"extra", 1}}}) {
    auto copy = j;
    copy["servers"][0].update(bad);
    try {
      Scenario::parse(copy);
      return 1;
    } catch (const std::invalid_argument &) {
    }
  }
  auto duplicate = j;
  duplicate["servers"].push_back(j["servers"][0]);
  try {
    Scenario::parse(duplicate);
    return 1;
  } catch (const std::invalid_argument &) {
  }
  auto max = j;
  max["servers"][0].update(Json{{"serviceMs", 60000}, {"capacity", 500}});
  max["arrivals"] = std::vector<int>(500, 30000000);
  auto full = SimulationEngine{}.run(Scenario::parse(max));
  CHECK(full["events"].size() == 2499 &&
        full["metrics"]["durationMs"] == 60000000);
  CHECK(full["metrics"]["avgLatencyMs"] == 15030000);
  max["arrivals"].push_back(30000000);
  try {
    Scenario::parse(max);
    return 1;
  } catch (const std::invalid_argument &) {
  }
  j.erase("arrivals");
  j["traffic"] = {{"count", 40}, {"intervalMs", 10}};
  j["servers"].push_back(
      {{"id", "b"}, {"serviceMs", 10}, {"capacity", 0}, {"weight", 1}});
  CHECK(run()["metrics"]["servers"][0]["assigned"] == 20);
  CHECK(run()["metrics"]["rejected"] == 0);
  j["policy"] = "weighted";
  auto weighted = run();
  std::string cycle;
  for (auto &e : weighted["events"])
    if (e["type"] == "REQUEST_ROUTED")
      cycle += e["server"].get<std::string>();
  CHECK(cycle.substr(0, 8) == "aabaaaba");
  CHECK(run()["metrics"]["servers"][0]["assigned"] == 30);
  j["traffic"]["count"] = 500;
  CHECK(run()["metrics"]["completed"] == 500);
  j["traffic"]["intervalMs"] = 0;
  j["servers"][0]["capacity"] = 500;
  auto burst = run();
  CHECK(burst["metrics"]["rejected"] == 124);
  CHECK(burst["metrics"]["completed"] == 376);
  CHECK(burst["metrics"]["maxQueue"] == 374);
  std::cout << "Engine checks passed\n";
}
