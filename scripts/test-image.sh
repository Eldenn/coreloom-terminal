#!/bin/sh
# Builds the image of Coreloom Terminal and starts it twice: the second time on the data of the first.
# SKIP_BUILD=1 uses the image that is there. Nobody can sign in: the browser tests do it, without
# Docker.
set -eu
cd "$(dirname "$0")/.."

image=coreloom-terminal:test
name=coreloom-terminal-test
url=http://127.0.0.1:8493

finish() {
  status=$?
  [ "$status" -eq 0 ] || docker logs "$name-web" || true
  docker rm --force --volumes "$name-web" "$name-postgres" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}
trap finish EXIT

[ -n "${SKIP_BUILD:-}" ] ||
  docker build --build-arg TERMINAL_VERSION=0.0.0-test --tag "$image" .

docker network create "$name" >/dev/null
docker run --detach --name "$name-postgres" --network "$name" \
  --env POSTGRES_USER=terminal --env POSTGRES_PASSWORD=only-for-tests --env POSTGRES_DB=terminal \
  postgres:17.12-alpine3.25 >/dev/null
sql() { docker exec "$name-postgres" psql -h 127.0.0.1 -U terminal -d terminal -tAc "$1"; }

# Tries for 30 seconds. Each attempt has its own limit: on WSL, a closed port never answers.
wait_for() {
  tries=30
  until "$@" >/dev/null 2>&1; do
    tries=$((tries - 1))
    [ "$tries" -gt 0 ] || {
      echo "Still waiting for: $*" >&2
      return 1
    }
    sleep 1
  done
}
start() {
  docker run --detach --init --name "$name-web" --network "$name" --publish 127.0.0.1:8493:3333 \
    --cap-drop ALL --security-opt no-new-privileges:true \
    --env APP_KEY=only-for-tests-only-for-tests-only --env APP_URL="$url" \
    --env DB_URL="postgres://terminal:only-for-tests@$name-postgres:5432/terminal" \
    --env OIDC_ISSUER=http://auth.invalid/oidc --env OIDC_CLIENT_ID=terminal \
    --env OIDC_CLIENT_SECRET=only-for-tests "$image" >/dev/null
  wait_for curl -fsS --max-time 1 "$url/api/health"
}

wait_for sql 'select 1'
start
curl -fsS "$url/api/health" | grep '"version":"0.0.0-test"'
curl -fsS "$url/api/session" | grep '{"user":null}'
curl -fsS "$url/spaces" | grep '<title>Coreloom Terminal</title>'
[ "$(docker exec "$name-web" id -un)" = node ]
sql "insert into users (logto_id, created_at, updated_at) values ('ada', now(), now())"

echo "== Again, on the same data"
docker stop "$name-web" >/dev/null
[ "$(docker inspect --format '{{.State.ExitCode}}' "$name-web")" = 0 ]
docker rm "$name-web" >/dev/null
start
curl -fsS "$url/api/health" | grep '"status":"ok"'
[ "$(sql 'select logto_id from users')" = ada ]
