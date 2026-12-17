#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../backend"
jar=target/cloudforge-0.3.0.jar
if [[ ! -f "$jar" ]]; then
  echo "Missing $jar. Run bash scripts/build.sh from the repository root first." >&2
  exit 1
fi
exec java -jar "$jar"
