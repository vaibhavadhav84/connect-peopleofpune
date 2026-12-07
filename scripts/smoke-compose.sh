#!/bin/sh
set -eu

# A fresh project owns these containers and its disposable database volume.
COMPOSE_PROJECT_NAME="pune-smoke-$(openssl rand -hex 8)"
POSTGRES_PASSWORD=$(openssl rand -hex 24)
export COMPOSE_PROJECT_NAME POSTGRES_PASSWORD
export WEB_PORT=0 API_PORT=0
trap 'docker compose down --volumes --remove-orphans' EXIT
docker compose config --quiet
docker compose up --build --detach --wait --wait-timeout 150

api=$(docker compose port api 3001)
web=$(docker compose port web 3000)
test "$(curl -fsS "http://$api/health/live")" = '{"status":"ok"}'
test "$(curl -fsS "http://$api/health/ready")" = '{"status":"ready"}'
curl -fsS "http://$web" | grep -q 'People of Pune'
tables=$(docker compose exec -T db psql -U pune_local -d peopleofpune -Atc \
  "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema')")
test "$tables" = 0
echo "Passed Compose web, API, PostgreSQL readiness and zero product tables."
