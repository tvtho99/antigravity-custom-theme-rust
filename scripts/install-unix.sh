#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CLI_BIN="$REPO_ROOT/target/release/agy-theme"
DAEMON_BIN="$REPO_ROOT/target/release/agy-theme-daemon"

cmd="${1:-install}"
shift || true

need_build=0
if [ ! -x "$CLI_BIN" ] || [ ! -x "$DAEMON_BIN" ]; then
    need_build=1
elif [ "$cmd" = "install" ] && [ -f "$REPO_ROOT/Cargo.toml" ] && command -v cargo >/dev/null 2>&1; then
    if [ "$REPO_ROOT/Cargo.toml" -nt "$CLI_BIN" ] || [ "$REPO_ROOT/Cargo.toml" -nt "$DAEMON_BIN" ]; then
        need_build=1
    elif [ -f "$REPO_ROOT/Cargo.lock" ] && { [ "$REPO_ROOT/Cargo.lock" -nt "$CLI_BIN" ] || [ "$REPO_ROOT/Cargo.lock" -nt "$DAEMON_BIN" ]; }; then
        need_build=1
    elif [ -d "$REPO_ROOT/src" ] && [ -n "$(find "$REPO_ROOT/src" -type f \( -newer "$CLI_BIN" -o -newer "$DAEMON_BIN" \) -print -quit)" ]; then
        need_build=1
    fi
fi

if [ "$need_build" -eq 1 ]; then
    if ! command -v cargo >/dev/null 2>&1; then
        echo "[install-unix] Error: Rust release binaries missing and 'cargo' not found in PATH." >&2
        exit 1
    fi
    echo "[install-unix] Building Rust release binaries..."
    (cd "$REPO_ROOT" && cargo build --release --locked)
fi

case "$cmd" in
    --foreground|foreground|run)
        exec "$CLI_BIN" --root "$REPO_ROOT" daemon "$@"
        ;;
    stop)
        exec "$CLI_BIN" --root "$REPO_ROOT" stop
        ;;
    status)
        exec "$CLI_BIN" --root "$REPO_ROOT" status
        ;;
    uninstall)
        exec "$CLI_BIN" --root "$REPO_ROOT" uninstall
        ;;
    install)
        exec "$CLI_BIN" --root "$REPO_ROOT" install "$@"
        ;;
    *)
        echo "Usage: $0 [install|--foreground|stop|status|uninstall] [--no-startup] [--watch-themes]" >&2
        exit 2
        ;;
esac
