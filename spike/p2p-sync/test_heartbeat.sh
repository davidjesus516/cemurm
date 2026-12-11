#!/usr/bin/env bash
# S2.1: heartbeat + two-way clock offset, conservative 0.5ms bound.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ "${1:-}" == --help ]]; then
  echo "Usage: $0 [duration_seconds [output.csv]] | --analyze combined.csv"
  echo 'PASS requires heartbeat and complete two-way samples from slave1 and slave2;'
  echo 'every |offset| + uncertainty must be <= 0.5ms. Inconclusive exits 1.'
  echo 'Live runs use unique multicast sessions, explicit slave READY and master END.'
  echo 'Requires cc, Python 3 (fcntl) and /dev/fd; overlapping output families reject concurrent writers.'
  echo 'All output artifacts must be regular, non-symlink files; no sidecar lock files.'
  echo 'Managed peers receive the requested duration (default 600s).'
  echo 'READY/END timeout is 5s; teardown escalates TERM to KILL after 1s per peer.'
  echo 'Analysis requires a regular non-symlink input, exactly 8 columns per row, and never modifies input.'
  echo 'INT/TERM cancels peers and analysis with bounded teardown: INVALID cancelled, exit 1.'
  echo 'Both verdicts are staged and published together; cancellation before publication emits no PASS.'
  echo 'Signals after publication begins cannot retract already published output.'
  exit 0
fi

if [[ "${1:-}" == --analyze ]]; then
  [[ $# == 2 ]] || { echo 'Expected --analyze combined.csv' >&2; exit 1; }
  OUTPUT_CSV="$2"
  BUILD_DIR=''
  DURATION=''
else
  DURATION="${1:-600}"
  [[ "$DURATION" =~ ^[1-9][0-9]*$ ]] || { echo 'Duration must be a positive integer' >&2; exit 1; }
  OUTPUT_CSV="${2:-${SCRIPT_DIR}/../results/p2p-heartbeat.csv}"
  mkdir -p "$(dirname "$OUTPUT_CSV")"
  # Always compile current source; never reuse an obsolete build/ binary.
  BUILD_DIR="$(mktemp -d)"
  PIDS=()
  cleanup() {
    trap '' INT TERM
    for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; done
    for pid in "${PIDS[@]}"; do wait "$pid" 2>/dev/null || true; done
    python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1])' "$BUILD_DIR"
  }
  trap cleanup EXIT
  trap 'exit 1' INT TERM
  cc -Wall -Wextra -Werror -O2 "${SCRIPT_DIR}/heartbeat_test.c" -o "${BUILD_DIR}/heartbeat_test"
fi

# An asynchronous child plus wait lets Bash run TERM traps immediately.
PIDS=()
python3 -u - "${BUILD_DIR}" "$DURATION" "$OUTPUT_CSV" <<'PY' &
import os
import stat
import fcntl
import selectors
import signal
import subprocess
import sys
import time
import uuid

binary_dir, duration, output = sys.argv[1:]
binary = os.path.join(binary_dir, 'heartbeat_test')
paths = [output] + [output + '.' + node for node in ('master', 'slave1', 'slave2')]
handles = {}
cancelled = False
pending_cancel = False

def cancel(signum, frame):
    global cancelled
    if not cancelled:
        cancelled = True
        print('❌ INVALID: cancelled')
    sys.exit(1)

def defer_cancel(signum, frame):
    # Remember cancellation without interrupting peer reaping. Never discard it.
    global pending_cancel
    pending_cancel = True

def switch_handlers(handler):
    # Install both dispositions as one masked transition: a second signal must
    # not escape between TERM and INT setup and skip peer reaping.
    previous = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGINT})
    try:
        signal.signal(signal.SIGTERM, handler)
        signal.signal(signal.SIGINT, handler)
    finally:
        signal.pthread_sigmask(signal.SIG_SETMASK, previous)

switch_handlers(cancel)

def regular_open(path, flags):
    # NONBLOCK prevents a swapped-in FIFO from hanging; NOFOLLOW rejects final symlinks.
    fd = os.open(path, flags | os.O_NONBLOCK | os.O_NOFOLLOW, 0o666)
    if not stat.S_ISREG(os.fstat(fd).st_mode):
        os.close(fd)
        raise ValueError('nonregular output')
    return fd

if binary_dir:
    try:
        # Validate the entire existing family before creating even empty files.
        for path in paths:
            try:
                mode = os.lstat(path).st_mode
            except FileNotFoundError:
                continue
            if not stat.S_ISREG(mode):
                raise ValueError('nonregular output')
        # Lock existing files first: a rejected overlap does not create new artifacts.
        ordered = sorted(paths, key=lambda p: not os.path.lexists(p))
        inodes = set()
        for path in ordered:
            fd = regular_open(path, os.O_RDWR | os.O_CREAT)
            handles[path] = fd
            identity = (os.fstat(fd).st_dev, os.fstat(fd).st_ino)
            if identity in inodes:
                raise ValueError('aliased artifacts')
            inodes.add(identity)
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print('Output CSV is already in use', file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError):
        print('Output artifacts must be regular files, not symlinks', file=sys.stderr)
        sys.exit(1)
    # /dev/fd may duplicate an FD without honoring C fopen's O_TRUNC on BSD.
    # Clear previous raw evidence explicitly while all four locks are held.
    for path in paths[1:]:
        os.ftruncate(handles[path], 0)
        os.lseek(handles[path], 0, os.SEEK_SET)
    # Pass pinned inodes, never reopen user-controlled pathnames for writing.
    raw_path = lambda node: '/dev/fd/' + str(handles[output + '.' + node])
    session = uuid.uuid4().hex
    peers = []

    def start_peer(*args, **kwargs):
        # Defer cancellation until Popen's child is registered for teardown.
        previous = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGINT})
        try:
            peer = subprocess.Popen(
                *args, **kwargs,
                preexec_fn=lambda: signal.pthread_sigmask(signal.SIG_SETMASK, previous))
            peers.append(peer)
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, previous)
        return peer

    try:
        signal.signal(signal.SIGTERM, cancel)
        signal.signal(signal.SIGINT, cancel)
        for node in ('slave1', 'slave2'):
            peer = start_peer([binary, '--role', 'slave', '--node-id', node,
                                     '--master-ip', '127.0.0.1', '--session', session,
                                     '--duration', duration, '--managed', '--ready',
                                     '--output', raw_path(node)],
                                    pass_fds=(handles[output + '.' + node],),
                                    stdout=subprocess.PIPE)
            with selectors.DefaultSelector() as selector:
                selector.register(peer.stdout, selectors.EVENT_READ)
                deadline = time.monotonic() + 5
                readiness = b''
                while len(readiness) < 6:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0 or not selector.select(timeout=remaining):
                        break
                    chunk = os.read(peer.stdout.fileno(), 6 - len(readiness))
                    if not chunk:
                        break
                    readiness += chunk
                if readiness != b'READY\n':
                    raise RuntimeError(node + ': readiness failed')
        master = start_peer([binary, '--role', 'master', '--duration', duration,
                                   '--session', session, '--output', raw_path('master')],
                                  pass_fds=(handles[output + '.master'],))
        if master.wait(timeout=int(duration) + 10) != 0:
            raise RuntimeError('master failed')
        for peer in peers[:-1]:
            if peer.wait(timeout=5) != 0:
                raise RuntimeError('slave failed')
    except (OSError, RuntimeError, subprocess.TimeoutExpired) as error:
        print(f'❌ INVALID: {error}')
        sys.exit(1)
    finally:
        switch_handlers(defer_cancel)
        for peer in peers:
            if peer.poll() is None:
                peer.terminate()
        for peer in peers:
            try:
                peer.wait(timeout=1)
            except subprocess.TimeoutExpired:
                peer.kill()
                peer.wait(timeout=3)
            if peer.stdout:
                peer.stdout.close()
        switch_handlers(cancel)
        if pending_cancel:
            cancel(None, None)

import csv
from collections import Counter
from decimal import Decimal, InvalidOperation

fields = ['role', 'node_id', 'seq', 'timestamp', 't1', 't2', 't3', 't4']
try:
    rows = []
    for path in paths[1:] if binary_dir else [output]:
        if binary_dir:
            fd = os.dup(handles[path])
            os.lseek(fd, 0, os.SEEK_SET)
            stream = os.fdopen(fd)
        else:
            try:
                stream = os.fdopen(regular_open(path, os.O_RDONLY))
            except (OSError, ValueError):
                raise ValueError('analysis input must be a regular file, not a symlink') from None
        with stream:
            reader = csv.reader(stream, strict=True)
            if next(reader, None) != fields:
                raise ValueError('expected four-timestamp CSV schema')
            for values in reader:
                if len(values) != len(fields):
                    raise ValueError('expected exactly 8 CSV columns per row')
                rows.append(dict(zip(fields, values)))
    if binary_dir:
        fd = os.dup(handles[output])
        os.ftruncate(fd, 0)
        os.lseek(fd, 0, os.SEEK_SET)
        with os.fdopen(fd, 'w') as stream:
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
    # Stage the entire verdict before touching stdout. In particular there is
    # no buffered slave1 PASS for cancel() or interpreter shutdown to flush.
    # Unbuffered stdout publishes this small batch in one write, not per line.
    # This is the output commit boundary, not a rollback guarantee for signals
    # delivered after the write has begun (or for arbitrary output devices).
    publication = ''.join(report + '\n' for _, report in reports)
    sys.stdout.write(publication)
    sys.exit(0 if all(v == '✅ PASS' for v, _ in reports) else 1)
except (OSError, ValueError, KeyError, TypeError, InvalidOperation, csv.Error) as error:
    print(f'❌ INVALID: {error}')
    sys.exit(1)
PY
PIDS=("$!")
# Analyze has no build tree/peers, but still must be reaped if interrupted.
if [[ -z "$BUILD_DIR" ]]; then
  trap 'for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; done' EXIT
  trap 'exit 1' INT TERM
fi
result=0
wait "${PIDS[0]}" || result=$?
PIDS=()
exit "$result"
