#!/usr/bin/env bash
set -euo pipefail

# Algorithm:
# 1. Load project-local environment variables when an API `.env` file exists.
# 2. Resolve the JuiceFS metadata URL, volume name, and storage backend settings.
# 3. Ensure supporting Docker services are up before formatting.
# 4. Use the locally built JuiceFS CLI to check whether the metadata backend is already formatted.
# 5. If it is not formatted, create the object-storage bucket when needed and format the volume once.
#
# First principles:
# - JuiceFS SDKs and mounts all point at the same metadata engine and object storage.
# - Formatting the metadata backend is the one irreversible bootstrap step that creates the volume.
# - Local development should use the same shape every time: Redis plus either MinIO or a local file bucket.
#
# Reductive:
# - Do not rebuild JuiceFS from source just to format a local dev volume.
# - Do not hide formatting inside API startup where it becomes hard to reason about.
# - Do not assume the bucket already exists when using MinIO or S3-compatible storage.
#
# Inductive:
# - We need local host access to Redis and optional MinIO through published ports.
# - We need a repeatable way to call the JuiceFS CLI binary we already built.
# - We need an idempotent status check before format.
#
# Deductive:
# - If the volume is already formatted, setup should stop at verification.
# - If the volume is not formatted, setup must create storage prerequisites and then format exactly once.

# Resolve the project root relative to this script so the command works from any cwd.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Keep one canonical project root for compose and data-directory references.
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# Load API environment variables when the local `.env` exists so one source of truth drives setup.
API_ENV_FILE="$PROJECT_ROOT/apps/api/.env"

if [[ -f "$API_ENV_FILE" ]]; then
  # Export every variable sourced from the API env file into this shell.
  set -a
  # shellcheck disable=SC1090
  source "$API_ENV_FILE"
  # Stop automatic exporting once the env file has been loaded.
  set +a
fi

# Prefer a project-local CLI binary, then fall back to the already built `/tmp/juicefs-cli` path.
readonly JUICEFS_CLI_BIN="${JUICEFS_CLI_BIN:-${PROJECT_ROOT}/bin/juicefs-cli}"
# Use the MinIO client image only when we need to create a bucket.
readonly MINIO_MC_IMAGE="${MINIO_MC_IMAGE:-minio/mc:RELEASE.2025-03-12T17-29-24Z}"

# The logical volume name is shared between CLI setup and the Node bridge.
readonly JUICEFS_VOLUME_NAME="${JUICEFS_VOLUME:-mesh-machine-dev}"
# The host CLI reaches Redis through the published localhost port by default.
readonly JUICEFS_META_URL="${JUICEFS_META:-redis://127.0.0.1:6379/1}"
# Storage mode can be `minio`, `s3`, or `file`; local dev defaults to MinIO for S3 parity.
readonly JUICEFS_STORAGE_KIND="${JUICEFS_STORAGE_KIND:-minio}"

# Keep one local directory for file-backed JuiceFS storage when `file` mode is selected.
readonly JUICEFS_LOCAL_BUCKET_DIR="${JUICEFS_LOCAL_BUCKET_DIR:-$PROJECT_ROOT/.dev/juicefs/local}"
# Default the local MinIO bucket name to the JuiceFS volume name so it stays predictable.
readonly JUICEFS_BUCKET_NAME="${JUICEFS_BUCKET_NAME:-$JUICEFS_VOLUME_NAME}"
# Default the MinIO endpoint to the published localhost port because the CLI runs on the host.
readonly JUICEFS_MINIO_ENDPOINT="${JUICEFS_MINIO_ENDPOINT:-http://127.0.0.1:9000}"
# Keep development credentials explicit and overridable from the environment.
readonly JUICEFS_MINIO_ACCESS_KEY="${JUICEFS_MINIO_ACCESS_KEY:-minioadmin}"
readonly JUICEFS_MINIO_SECRET_KEY="${JUICEFS_MINIO_SECRET_KEY:-minioadmin}"
# Allow callers to override the concrete bucket URL for remote S3 or custom endpoints.
readonly JUICEFS_BUCKET_URL_OVERRIDE="${JUICEFS_BUCKET_URL:-}"

# Normalize the file-backed bucket URL into the format expected by `juicefs format`.
readonly JUICEFS_FILE_BUCKET_URL="file://$JUICEFS_LOCAL_BUCKET_DIR/$JUICEFS_VOLUME_NAME"
# Normalize the MinIO bucket URL into the S3-style endpoint form expected by `juicefs format`.
readonly JUICEFS_MINIO_BUCKET_URL="${JUICEFS_MINIO_ENDPOINT%/}/$JUICEFS_BUCKET_NAME"

##
# How:
# The helper verifies that the expected host CLI binary exists and is executable
# before the script attempts any `status` or `format` operation.
#
# What:
# The JuiceFS CLI binary locator and guard.
#
# Why:
# Using the already built host CLI removes Docker indirection, but only if the
# script fails clearly when that binary is missing.
##
ensure_juicefs_cli() {
  # Use the project-local binary when it exists.
  if [[ -x "$JUICEFS_CLI_BIN" ]]; then
    return
  fi

  # Fall back to the known temporary build path from the earlier local build.
  if [[ "$JUICEFS_CLI_BIN" == "${PROJECT_ROOT}/bin/juicefs-cli" && -x /tmp/juicefs-cli ]]; then
    return
  fi

  echo "JuiceFS CLI binary not found. Set JUICEFS_CLI_BIN or place the built binary at $JUICEFS_CLI_BIN" >&2
  exit 1
}

##
# How:
# The helper chooses the effective host CLI path and executes it with the
# object-storage credentials exported in the environment.
#
# What:
# The shared host-side JuiceFS CLI wrapper.
#
# Why:
# One wrapper keeps binary path resolution and credential handling consistent
# across `status` and `format` calls.
##
run_juicefs() {
  # Prefer the explicit project-local binary when it exists; otherwise reuse the known temporary build output.
  local cli_bin="$JUICEFS_CLI_BIN"
  if [[ ! -x "$cli_bin" && -x /tmp/juicefs-cli ]]; then
    cli_bin="/tmp/juicefs-cli"
  fi

  # Pass object-storage credentials through the environment expected by the JuiceFS CLI.
  ACCESS_KEY="$JUICEFS_MINIO_ACCESS_KEY" \
  SECRET_KEY="$JUICEFS_MINIO_SECRET_KEY" \
  "$cli_bin" \
  "$@"
}

##
# How:
# The helper uses the MinIO client container against the published localhost
# endpoint to create the target bucket idempotently before JuiceFS formatting.
#
# What:
# The MinIO bucket bootstrap helper.
#
# Why:
# S3-compatible backends require the bucket to exist before JuiceFS can write
# objects into it.
##
ensure_minio_bucket() {
  # Create the bucket through the MinIO API using a short-lived helper container.
  docker run --rm \
    "$MINIO_MC_IMAGE" \
    sh -c "\
      mc alias set local '$JUICEFS_MINIO_ENDPOINT' '$JUICEFS_MINIO_ACCESS_KEY' '$JUICEFS_MINIO_SECRET_KEY' >/dev/null 2>&1 && \
      mc mb --ignore-existing 'local/$JUICEFS_BUCKET_NAME' >/dev/null 2>&1 \
    "
}

##
# How:
# The helper checks the compose service state and starts the requested service
# when it is not already running.
#
# What:
# A small compose-service readiness bootstrap.
#
# Why:
# The JuiceFS CLI can only format against live Redis and optional MinIO services.
##
ensure_service_running() {
  # Read the current container id for the compose service, if one exists.
  local container_id
  container_id="$(docker compose -f "$PROJECT_ROOT/docker-compose.yml" ps -q "$1")"

  if [[ -n "$container_id" ]]; then
    # When the service container exists and is already running, no action is needed.
    local status
    status="$(docker inspect -f '{{.State.Status}}' "$container_id")"
    if [[ "$status" == "running" ]]; then
      return
    fi
  fi

  # Start the compose service in detached mode when it is missing or stopped.
  docker compose -f "$PROJECT_ROOT/docker-compose.yml" up -d "$1"
}

##
# How:
# The helper picks the storage type and bucket URL that should be passed to
# `juicefs format`, based on the chosen local or S3-compatible backend.
#
# What:
# The storage argument resolver.
#
# Why:
# Keeping this branching in one place avoids duplicating backend-specific setup
# logic throughout the script.
##
resolve_storage_args() {
  case "$JUICEFS_STORAGE_KIND" in
    file)
      # Make sure the local bucket directory exists before formatting into it.
      mkdir -p "$JUICEFS_LOCAL_BUCKET_DIR"
      printf '%s\n%s\n' "file" "$JUICEFS_FILE_BUCKET_URL"
      ;;
    minio)
      # MinIO uses the S3 driver with a compose-network endpoint URL.
      printf '%s\n%s\n' "s3" "${JUICEFS_BUCKET_URL_OVERRIDE:-$JUICEFS_MINIO_BUCKET_URL}"
      ;;
    s3)
      # Real S3 requires an explicit bucket URL from the caller.
      if [[ -z "$JUICEFS_BUCKET_URL_OVERRIDE" ]]; then
        echo "JUICEFS_BUCKET_URL is required when JUICEFS_STORAGE_KIND=s3" >&2
        exit 1
      fi
      printf '%s\n%s\n' "s3" "$JUICEFS_BUCKET_URL_OVERRIDE"
      ;;
    *)
      echo "Unsupported JUICEFS_STORAGE_KIND: $JUICEFS_STORAGE_KIND" >&2
      exit 1
      ;;
  esac
}

# Redis must always be available because it is the metadata engine for local setup.
ensure_service_running redis

# The host-side JuiceFS CLI must exist before we try to use it.
ensure_juicefs_cli

# MinIO is required only when the chosen storage backend is MinIO-backed.
if [[ "$JUICEFS_STORAGE_KIND" == "minio" ]]; then
  ensure_service_running minio
  ensure_minio_bucket
fi

# Resolve the concrete storage driver name and bucket URL once for the final command.
mapfile -t STORAGE_ARGS < <(resolve_storage_args)
# The first line is the JuiceFS storage driver name.
STORAGE_TYPE="${STORAGE_ARGS[0]}"
# The second line is the bucket URL passed to `juicefs format`.
STORAGE_BUCKET="${STORAGE_ARGS[1]}"

# When `status` succeeds, the metadata backend is already formatted and no further action is needed.
if run_juicefs status "$JUICEFS_META_URL" >/dev/null 2>&1; then
  echo "JuiceFS volume '$JUICEFS_VOLUME_NAME' is already formatted at $JUICEFS_META_URL"
  exit 0
fi

# Format the JuiceFS volume exactly once with ACL support enabled for the agreed sharing model.
run_juicefs format \
  --storage "$STORAGE_TYPE" \
  --bucket "$STORAGE_BUCKET" \
  --enable-acl \
  "$JUICEFS_META_URL" \
  "$JUICEFS_VOLUME_NAME"

echo "JuiceFS volume '$JUICEFS_VOLUME_NAME' formatted successfully"
