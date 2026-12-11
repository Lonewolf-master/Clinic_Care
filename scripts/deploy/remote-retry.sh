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
# Two transport hazards are handled here:
#   1. Silent long commands (docker pulls and builds stream little output)
#      make the SSH channel look idle, and a middlebox then resets it
#      mid-run. Every invocation therefore carries SSH keepalives
#      (ServerAliveInterval), which keep the mapping alive and also turn a
#      dead peer into a fast exit 255 instead of an indefinite hang.
#   2. Transient drops are retried on exit status 255 only — ssh/scp's
#      connection-error status. A remote command's own failure is passed
#      through unchanged and is never retried. Commands that consume stdin
#      (pipes or file redirects) run exactly once, because their input
#      cannot be replayed.
#
# Usage: remote-retry.sh <ssh|scp> [args...]
#   env DEPLOY_RETRY_ATTEMPTS  attempts including the first (default 3)
#   env DEPLOY_RETRY_DELAY     seconds between attempts (default 15)
set -uo pipefail

attempts="${DEPLOY_RETRY_ATTEMPTS:-3}"
delay="${DEPLOY_RETRY_DELAY:-15}"
transport_options=(-o ServerAliveInterval=10 -o ServerAliveCountMax=12 -o ConnectTimeout=20)

stdin_kind="$(readlink /proc/self/fd/0 2>/dev/null || echo unknown)"
case "$stdin_kind" in
  /dev/null|/dev/tty*|/dev/pts/*|unknown|'')
    replayable=1 ;;
  *)
    replayable=0 ;;
esac

attempt=1
while :; do
  command_name="$1"
  shift
  if [ "$command_name" = ssh ] || [ "$command_name" = scp ]; then
    "$command_name" "${transport_options[@]}" "$@"
  else
    "$command_name" "$@"
  fi
  rc=$?
  set -- "$command_name" "$@"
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
