#!/usr/bin/env bash
# Measure gnome-shell CPU and memory over a period. Read-only: it only reads /proc.
# Usage: ./scripts/measure-shell.sh [seconds=300] [pid]
# Method (docs/PERFORMANCE.md §4): run once with SnowScape disabled, once enabled, same
# windows/workload, plugged in; compare the averages.
set -euo pipefail
SECS="${1:-300}"
PID="${2:-$(pgrep -u "$(id -u)" -x gnome-shell | head -1)}"
[ -n "$PID" ] || { echo "gnome-shell not found" >&2; exit 1; }
HZ=$(getconf CLK_TCK); CPUS=$(nproc)
ticks() { awk '{print $14 + $15}' "/proc/$PID/stat"; }
rss()   { awk '/^VmRSS/{print $2}' "/proc/$PID/status"; }

echo "gnome-shell PID $PID, sampling ${SECS}s (CPUs: $CPUS)…"
t0=$(ticks); r0=$(rss); start=$(date +%s.%N)
sleep "$SECS"
t1=$(ticks); r1=$(rss); end=$(date +%s.%N)
awk -v t0="$t0" -v t1="$t1" -v hz="$HZ" -v s="$start" -v e="$end" -v c="$CPUS" -v r0="$r0" -v r1="$r1" 'BEGIN {
    el = e - s; core = (t1 - t0) / hz / el * 100;
    printf "CPU: %.2f%% of one core = %.2f%% of the whole machine\n", core, core / c;
    printf "RSS: %.1f MB -> %.1f MB (%+.1f MB)\n", r0 / 1024, r1 / 1024, (r1 - r0) / 1024;
}'
