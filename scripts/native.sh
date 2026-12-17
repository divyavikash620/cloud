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
if echo '{}' | engine/build/cloudforge > "$first"; then exit 1; else test "$?" = 2; fi
grep -q INVALID_SCENARIO "$first"
