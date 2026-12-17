#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/native.sh
(cd frontend && npm ci && npm run build)
(cd backend && TEST_NATIVE=1 mvn -B -ntp package)
