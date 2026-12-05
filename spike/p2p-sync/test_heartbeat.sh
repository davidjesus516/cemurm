#!/usr/bin/env bash
# S2.1: heartbeat + two-way clock offset, conservative 0.5ms bound.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ "${1:-}" == --help ]]; then
  echo "Usage: $0 [duration_seconds [output.csv]] | --analyze combined.csv"
  echo 'PASS requires heartbeat and complete two-way samples from slave1 and slave2;'
  echo 'every |offset| + uncertainty must be <= 0.5ms. Inconclusive exits 1.'
  echo 'Live runs use unique multicast sessions, explicit slave READY and master END.'
  echo 'Requires cc, Python 3 and flock; same output (including default) rejects concurrent writers.'
  echo 'READY/END timeout is 5s; teardown escalates TERM to KILL after 1s per peer.'
  echo 'Analysis requires exactly 8 columns in every CSV row and never modifies input.'
  exit 0
fi

if [[ "${1:-}" == --analyze ]]; then
  [[ $# == 2 ]] || { echo 'Expected --analyze combined.csv' >&2; exit 1; }
  OUTPUT_CSV="$2"
  SOURCES=()
else
  DURATION="${1:-600}"
  [[ "$DURATION" =~ ^[1-9][0-9]*$ ]] || { echo 'Duration must be a positive integer' >&2; exit 1; }
  OUTPUT_CSV="${2:-${SCRIPT_DIR}/../results/p2p-heartbeat.csv}"
  mkdir -p "$(dirname "$OUTPUT_CSV")"
  # Lock the consolidated inode without truncation, before any raw file writes.
  # Never unlink/replace this inode: that would allow a concurrent second lock.
  exec 9>>"$OUTPUT_CSV"
  flock -n 9 || { echo 'Output CSV is already in use' >&2; exit 1; }
  # Always compile current source; never reuse an obsolete build/ binary.
  BUILD_DIR="$(mktemp -d)"
  PIDS=()
  cleanup() {
    for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; done
    for pid in "${PIDS[@]}"; do wait "$pid" 2>/dev/null || true; done
    python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1])' "$BUILD_DIR"
  }
  trap cleanup EXIT
  trap 'exit 1' INT TERM
  cc -Wall -Wextra -Werror -O2 "${SCRIPT_DIR}/heartbeat_test.c" -o "${BUILD_DIR}/heartbeat_test"
  python3 - "${BUILD_DIR}/heartbeat_test" "$DURATION" "$OUTPUT_CSV" <<'RUN'
import selectors
import subprocess
import sys
import uuid

binary, duration, output = sys.argv[1:]
session = uuid.uuid4().hex
peers = []
try:
    for node in ('slave1', 'slave2'):
        peer = subprocess.Popen([binary, '--role', 'slave', '--node-id', node,
                                 '--master-ip', '127.0.0.1', '--session', session,
                                 '--managed', '--ready', '--output', output + '.' + node],
                                stdout=subprocess.PIPE)
        peers.append(peer)
        with selectors.DefaultSelector() as selector:
            selector.register(peer.stdout, selectors.EVENT_READ)
            if not selector.select(timeout=5) or peer.stdout.read1(6) != b'READY\n':
                raise RuntimeError(node + ': readiness failed')
    master = subprocess.Popen([binary, '--role', 'master', '--duration', duration,
                               '--session', session, '--output', output + '.master'])
    peers.append(master)
    if master.wait(timeout=int(duration) + 10) != 0:
        raise RuntimeError('master failed')
    for peer in peers[:-1]:
        if peer.wait(timeout=5) != 0:
            raise RuntimeError('slave failed')
except (OSError, RuntimeError, subprocess.TimeoutExpired) as error:
    print(f'❌ INVALID: {error}')
    sys.exit(1)
finally:
    for peer in peers:
        if peer.poll() is None:
            peer.terminate()
    for peer in peers:
        try:
            peer.wait(timeout=1)
        except subprocess.TimeoutExpired:
            peer.kill()
            peer.wait(timeout=1)
        if peer.stdout:
            peer.stdout.close()
RUN
  SOURCES=("${OUTPUT_CSV}.master" "${OUTPUT_CSV}.slave1" "${OUTPUT_CSV}.slave2")
fi

python3 - "$OUTPUT_CSV" "${SOURCES[@]}" <<'PY'
import csv
import sys
from collections import Counter
from decimal import Decimal, InvalidOperation

fields = ['role', 'node_id', 'seq', 'timestamp', 't1', 't2', 't3', 't4']
try:
    rows = []
    for path in sys.argv[2:] or [sys.argv[1]]:
        with open(path) as stream:
            reader = csv.reader(stream, strict=True)
            if next(reader, None) != fields:
                raise ValueError('expected four-timestamp CSV schema')
            for values in reader:
                if len(values) != len(fields):
                    raise ValueError('expected exactly 8 CSV columns per row')
                rows.append(dict(zip(fields, values)))
    if len(sys.argv) > 2:
        with open(sys.argv[1], 'w') as stream:
            writer = csv.DictWriter(stream, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)
    for row in rows:
        if row['role'] not in ('master', 'slave', 'sync') or not row['seq'].isdigit():
            raise ValueError('unknown role or malformed sequence')
        if row['role'] == 'master' and row['node_id'] != 'master':
            raise ValueError('unexpected master node')
        if row['role'] != 'master' and row['node_id'] not in ('slave1', 'slave2'):
            raise ValueError('unexpected slave node')
        if not Decimal(row['timestamp']).is_finite():
            raise ValueError('non-finite heartbeat timestamp')
    master_counts = Counter(r['seq'] for r in rows if r['role'] == 'master' and r['node_id'] == 'master')
    if not master_counts or any(count != 1 for count in master_counts.values()):
        raise ValueError('missing or duplicate master heartbeat')
    reports = []
    for node in ('slave1', 'slave2'):
        hb_counts = Counter(r['seq'] for r in rows if r['role'] == 'slave' and r['node_id'] == node)
        sync = [r for r in rows if r['role'] == 'sync' and r['node_id'] == node]
        sync_counts = Counter(r['seq'] for r in sync)
        if (not hb_counts or not sync_counts or
                any(count != 1 for count in (*hb_counts.values(), *sync_counts.values())) or
                hb_counts.keys() != master_counts.keys() or
                sync_counts.keys() != hb_counts.keys()):
            raise ValueError(f'{node}: missing or duplicate heartbeat/two-way samples')
        samples = []
        for row in sync:
            t1, t2, t3, t4 = (Decimal(row[k]) for k in ('t1', 't2', 't3', 't4'))
            if not all(t.is_finite() for t in (t1, t2, t3, t4)):
                raise ValueError(f'{node}: non-finite timestamp')
            rtt = (t4 - t1) - (t3 - t2)
            if t4 < t1 or t3 < t2 or rtt < 0:
                raise ValueError(f'{node}: invalid time ordering/negative network RTT')
            offset = ((t2 - t1) + (t3 - t4)) * 500  # master minus slave, ms
            uncertainty = rtt * 500 + Decimal('0.002')  # 2us margin
            samples.append((offset, uncertainty, row['seq']))
        worst = max(samples, key=lambda x: abs(x[0]) + x[1])
        if all(abs(o) + u <= Decimal('0.5') for o, u, _ in samples):
            verdict = '✅ PASS'
        elif any(abs(o) - u > Decimal('0.5') for o, u, _ in samples):
            verdict = '❌ FAIL'
        else:
            verdict = '❌ INCONCLUSIVE'
        diagnostic = ''
        if verdict == '❌ FAIL':
            decisive = max(samples, key=lambda x: abs(x[0]) - x[1])
            diagnostic = (f' failing_seq={decisive[2]}'
                          f' lower_bound_ms={abs(decisive[0]) - decisive[1]:.6f}')
        reports.append((verdict, f'{node}: {verdict} samples={len(samples)} '
                        f'offset_ms={worst[0]:.3f} uncertainty_ms={worst[1]:.3f} '
                        f'bound_ms={abs(worst[0]) + worst[1]:.3f} target_ms=0.500' + diagnostic))
    for _, report in reports:
        print(report)
    sys.exit(0 if all(v == '✅ PASS' for v, _ in reports) else 1)
except (OSError, ValueError, KeyError, TypeError, InvalidOperation, csv.Error) as error:
    print(f'❌ INVALID: {error}')
    sys.exit(1)
PY
