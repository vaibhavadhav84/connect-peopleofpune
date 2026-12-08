#!/bin/sh
set -eu

# A fresh project owns these containers and its disposable database volume.
COMPOSE_PROJECT_NAME="pune-smoke-$(openssl rand -hex 8)"
POSTGRES_PASSWORD=$(openssl rand -hex 24)
POSTGRES_APP_PASSWORD=$(openssl rand -hex 24)
export COMPOSE_PROJECT_NAME POSTGRES_PASSWORD POSTGRES_APP_PASSWORD
export SUPABASE_URL='' SUPABASE_PUBLISHABLE_KEY=''
export WEB_PORT=0 API_PORT=0
trap 'docker compose down --volumes --remove-orphans' EXIT
docker compose config --quiet
# Start with Phase 01's database name, owner, volume layout and empty schema.
docker compose up --detach --wait db
owner_sql() {
  docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U pune_local -d peopleofpune -Atc "$1"
}
test "$(owner_sql "SELECT to_regclass('pune.member') IS NULL")" = t
owner_sql "COMMENT ON DATABASE peopleofpune IS 'phase01 smoke marker'" >/dev/null
docker compose up --build --detach --wait --wait-timeout 150

api=$(docker compose port api 3001)
web=$(docker compose port web 3000)
test "$(curl -fsS "http://$api/health/live")" = '{"status":"ok"}'
test "$(curl -fsS "http://$api/health/ready")" = '{"status":"ready"}'
curl -fsS "http://$web" | grep -q 'People of Pune'
curl -fsS "http://$web/avatars/banyan.png" -o /dev/null
test "$(curl -sS -o /dev/null -w '%{http_code}' "http://$api/api/v1/me")" = 401

# A redeploy must leave migrated data and existing database metadata intact.
owner_sql "INSERT INTO pune.member (id) VALUES ('8effa399-5a2d-4ad8-81aa-8e5b8b1384be')" >/dev/null
docker compose run --rm --no-deps migrate
test "$(owner_sql "SELECT shobj_description(oid, 'pg_database') FROM pg_database WHERE datname=current_database()")" = 'phase01 smoke marker'
test "$(owner_sql "SELECT count(*) FROM pune.member WHERE id='8effa399-5a2d-4ad8-81aa-8e5b8b1384be'")" = 1
test "$(owner_sql "SELECT count(*) FROM pune.profile")" = 0

# Exercise password authentication and inspect effective privileges under the app login.
allowed=$(PGPASSWORD="$POSTGRES_APP_PASSWORD" docker compose exec -T -e PGPASSWORD db \
  psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U pune_runtime -d peopleofpune -Atc "
    SELECT has_schema_privilege('pune', 'USAGE')
       AND NOT has_schema_privilege('pune', 'CREATE')
       AND has_table_privilege('pune.profile', 'SELECT')
       AND has_table_privilege('pune.profile', 'INSERT')
       AND has_column_privilege('pune.profile', 'display_name', 'UPDATE')
       AND has_column_privilege('pune.member', 'id', 'INSERT')
       AND NOT has_column_privilege('pune.member', 'role', 'INSERT')
       AND NOT has_column_privilege('pune.member', 'status', 'UPDATE')
       AND NOT has_table_privilege('pune._prisma_migrations', 'SELECT')
       AND NOT has_table_privilege('pune.member', 'DELETE')")
test "$allowed" = t
echo "Passed container health, protected API, avatar delivery, volume upgrade, migration replay and runtime grants."
