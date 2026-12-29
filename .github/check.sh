#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
prettier --check scripts/go.mjs
oxlint scripts
tsc --allowJs --checkJs --noEmit --strict --target es2023 --module nodenext scripts/go.mjs
node --test --experimental-test-coverage --test-coverage-include-all --test-coverage-lines=100 --test-coverage-functions=100 --test-coverage-branches=100 --test-coverage-include='scripts/**' .github/links.test.mjs
npm run build
