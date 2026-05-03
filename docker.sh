#!/usr/bin/env sh

set -eu

IMAGE_NAME="${IMAGE_NAME:-pokemon-challenge}"
CONTAINER_NAME="${CONTAINER_NAME:-pokemon-challenge}"
ENV_FILE="${ENV_FILE:-.env}"
HOST_PORT="${HOST_PORT:-5000}"
CONTAINER_PORT="${CONTAINER_PORT:-5000}"

usage() {
  cat <<'EOF'
Usage: ./docker.sh <command>

Commands:
  build         Build the runtime image
  run           Run the application container
  test          Run the full test suite in Docker
  test-unit     Run unit tests in Docker
  test-e2e      Run end-to-end tests in Docker
  coverage      Run the full test suite in Docker with coverage
EOF
}

build_image() {
  docker build -t "$IMAGE_NAME" .
}

build_test_image() {
  docker build --target test-base -t "$IMAGE_NAME:test-base" .
}

run_container() {
  build_image
  cleanup() {
    docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  }

  trap cleanup INT TERM

  docker run \
    --name "$CONTAINER_NAME" \
    --env-file "$ENV_FILE" \
    --rm \
    -p "$HOST_PORT:$CONTAINER_PORT" \
    "$IMAGE_NAME" &

  container_pid=$!

  wait "$container_pid"
  status=$?

  trap - INT TERM

  return "$status"
}

run_test_command() {
  command="$1"
  build_test_image
  docker run \
    --env-file "$ENV_FILE" \
    --rm \
    "$IMAGE_NAME:test-base" \
    sh -lc "$command"
}

if [ "$#" -ne 1 ]; then
  usage
  exit 1
fi

case "$1" in
  build)
    build_image
    ;;
  run)
    run_container
    ;;
  test)
    run_test_command "npm test"
    ;;
  test-unit)
    run_test_command "npm run test:unit"
    ;;
  test-e2e)
    run_test_command "npm run test:e2e"
    ;;
  coverage)
    run_test_command "npm run test:coverage"
    ;;
  *)
    usage
    exit 1
    ;;
esac
