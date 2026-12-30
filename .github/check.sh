#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
export PATH="$PWD/node_modules/.bin:$PATH"
checks=.github/checks

shellcheck build.sh .github/check.sh
prettier --check "decks/*/index.html" "scripts/**/*.mjs" "*.json" "$checks/**" ".github/**/*.yml"

# Lint and type check the scripts, the check tooling and the static deck's inline script.
node "$checks/extract.mjs"
oxlint --deny-warnings scripts "$checks"
oxlint --deny-warnings --no-ignore .checks/inline
for project in tsconfig.json tsconfig.inline.json; do
  tsc -p "$checks/$project"
  type-coverage -p "$checks/$project" --strict --at-least 100
done

# go.mjs writes next to itself, so its tests run in a copy. A test never touches the real registry.
rm -rf .checks/cli
mkdir -p .checks/cli
cp -R scripts "$checks/go.test.mjs" .checks/cli/
(
  cd .checks/cli
  node --test --experimental-test-coverage --test-coverage-include-all \
    --test-coverage-include='scripts/**' --test-coverage-lines=100 \
    --test-coverage-functions=100 --test-coverage-branches=100 go.test.mjs
)

# Build every deck from its lockfile, then test the built site in Chromium.
for deck in decks/*/package.json; do
  pnpm --dir "$(dirname "$deck")" install --frozen-lockfile
done
npm run build
playwright install chromium
playwright test -c "$checks/playwright.config.mjs"
