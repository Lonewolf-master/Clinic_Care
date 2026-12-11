#!/usr/bin/env bash
# Retry a remote deploy command when the SSH transport itself fails.
#
# The deploy's remote commands are idempotent by design (the release model is
# re-run-safe: the release marker is recorded before any host mutation and
# every later step may resume), so re-running a command whose connection was
# dropped mid-stream can never double-apply a change. Dropped SSH sessions
# have recurred on this deployment path ("Connection reset by peer",
# "Broken pipe", exit 255) and each one used to fail a whole deploy run.
#
# Retries happen ONLY on exit status 255, which ssh/scp use exclusively for
# connection-level errors (a remote command's own failure is passed through
# unchanged and is never retried). Commands that consume stdin (pipes or file
# redirects) run exactly once, because their input cannot be replayed.
#
# Usage: remote-retry.sh <ssh|scp> [args...]
#   env DEPLOY_RETRY_ATTEMPTS  attempts including the first (default 3)
#   env DEPLOY_RETRY_DELAY     seconds between attempts (default 15)
set -uo pipefail

attempts="${DEPLOY_RETRY_ATTEMPTS:-3}"
delay="${DEPLOY_RETRY_DELAY:-15}"

stdin_kind="$(readlink /proc/self/fd/0 2>/dev/null || echo unknown)"
case "$stdin_kind" in
  /dev/null|/dev/tty*|/dev/pts/*|unknown|'')
    replayable=1 ;;
  *)
    replayable=0 ;;
esac

attempt=1
while :; do
  "$@"
  rc=$?
  if [ "$rc" -ne 255 ]; then
    exit "$rc"
  fi
  if [ "$replayable" -ne 1 ] || [ "$attempt" -ge "$attempts" ]; then
    echo "remote command failed with an SSH transport error (exit 255), attempt ${attempt}/${attempts}: $*" >&2
    exit 255
  fi
  echo "SSH transport error (exit 255) on attempt ${attempt}/${attempts}; retrying in ${delay}s: $*" >&2
  sleep "$delay"
  attempt=$((attempt + 1))
done
