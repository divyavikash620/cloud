#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
cmake -S engine -B engine/build
cmake --build engine/build -j 3
ctest --test-dir engine/build --output-on-failure
first=$(mktemp)
second=$(mktemp)
trap 'rm -f "$first" "$second"' EXIT
for file in scenarios/*.json; do
 engine/build/cloudforge < "$file" > "$first"
 engine/build/cloudforge < "$file" > "$second"
 cmp "$first" "$second"
done

expect_invalid_scenario() {
  local status=0
  engine/build/cloudforge > "$first" || status=$?
  test "$status" = 2
  grep -q INVALID_SCENARIO "$first"
  grep -q "$1" "$first"
}

printf '{}' | expect_invalid_scenario 'Expected version'
printf '[]' | expect_invalid_scenario 'Expected version'
printf '{"x":[[[[[[[[[1]]]]]]]]]}' | expect_invalid_scenario 'Excessive nesting'
# Keep the rest of the document valid to isolate these parser checks.
sed 's/"version":1/"version":1,"version":1/' scenarios/unequal.json |
  expect_invalid_scenario 'Duplicate key'
{ cat scenarios/unequal.json; printf '\0trailing'; } | expect_invalid_scenario 'NUL byte'
printf '%32769s' ' ' > "$second"
expect_invalid_scenario '32 KiB' < "$second"
