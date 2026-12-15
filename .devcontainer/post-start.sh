#!/usr/bin/env bash
# Runs every time the Codespace starts: points Grafana at its public URL and starts it.
set -euo pipefail

if [ -n "${CODESPACE_NAME:-}" ]; then
  # docker compose reads .env (gitignored); Grafana needs its forwarded URL to accept the browser's requests.
  touch .env
  grep -v '^GRAFANA_ROOT_URL=' .env > .env.tmp || true
  echo "GRAFANA_ROOT_URL=https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}/" >> .env.tmp
  mv .env.tmp .env
fi

for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 2; done
docker compose up -d lgtm
