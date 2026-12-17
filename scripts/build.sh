#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/native.sh
(cd frontend && npm ci && npm run build)
(cd backend && TEST_NATIVE=1 mvn -B -ntp clean package)

# Check the actual Spring Boot resources, including the absence of stale chunks.
artifact="$PWD/backend/target/cloudforge-0.3.0.jar"
check=$(mktemp -d)
trap 'rm -rf "$check"' EXIT
(cd "$check" && jar xf "$artifact" BOOT-INF/classes/static)
diff -qr frontend/dist "$check/BOOT-INF/classes/static"
echo "Verified packaged frontend in $(basename "$artifact")"
