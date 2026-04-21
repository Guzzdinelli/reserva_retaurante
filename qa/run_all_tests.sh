#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
node --check app.js
node --check js/core-utils.js
node --check js/core-storage.js
for test_file in qa/sprint*_tests.js; do
  echo "RUN ${test_file}"
  node "$test_file"
done
