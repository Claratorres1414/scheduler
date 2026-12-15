#!/usr/bin/env bash
# Runs once when the Codespace (or its prebuild) is created: everything slow happens here,
# so the student only has to run `pnpm dev`.
set -euo pipefail

# The image ships a global pnpm installed by npm; pin it to the version in package.json.
npm install --global "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")"
export PATH="$(npm config get prefix)/bin:$PATH"

pnpm install --frozen-lockfile
pnpm db:setup

# Download the Grafana image now, not in the middle of the class.
for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 2; done
docker compose pull lgtm
