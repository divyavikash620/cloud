#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../backend"
exec java -jar target/cloudforge-0.2.0.jar
