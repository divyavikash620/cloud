#include "engine.hpp"
#include <iostream>
#include <set>
using namespace forge;
int main() {
  int status = 2;
  try {
    std::string data;
    char c;
    while (std::cin.get(c)) {
      if (data.size() >= 32768)
        throw std::invalid_argument("Scenario exceeds 32 KiB");
      if (c == '\0')
        throw std::invalid_argument("Unexpected NUL byte");
      data += c;
    }
    std::vector<std::set<std::string>> keys;
    auto validate = [&](int depth, Json::parse_event_t event, Json &value) {
      using Kind = Json::parse_event_t;
      if (depth > 8)
        throw std::invalid_argument("Excessive nesting");
      if (event == Kind::object_start)
        keys.emplace_back();
      if (event == Kind::object_end)
        keys.pop_back();
      if (event == Kind::key &&
          !keys.back().insert(value.get<std::string>()).second)
        throw std::invalid_argument("Duplicate key");
      return true;
    };
    auto scenario = Scenario::parse(Json::parse(data, validate));
    status = 3;
    const size_t limit = scenario.version == 2 ? 1572864 : 524288;
    auto output = SimulationEngine{}.run(std::move(scenario)).dump();
    if (output.size() > limit)
      throw std::length_error("Native result exceeds the versioned byte limit");
    std::cout << output << '\n';
    return 0;
  } catch (const std::exception &e) {
    std::string message = std::string(e.what()).substr(0, 300);
    std::cerr << message << '\n';
    std::cout << Json{{"version", 1},
                      {"error",
                       status == 2 ? "INVALID_SCENARIO" : "ENGINE_FAILURE"},
                      {"message", message}}
                     .dump(-1, ' ', false, Json::error_handler_t::replace)
              << '\n';
    return status;
  }
}
