#!/usr/bin/env python3
"""Public CSV/protocol regressions; stdlib only, all scratch in system temp."""
import csv
import os
import selectors
import fcntl
import pathlib
import socket
import subprocess
import tempfile
import time
import unittest

ROOT = pathlib.Path(__file__).resolve().parent
FIELDS = ['role', 'node_id', 'seq', 'timestamp', 't1', 't2', 't3', 't4']


class ClockSyncTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scratch = tempfile.TemporaryDirectory(prefix='p2p-clock-')
        cls.binary = pathlib.Path(cls.scratch.name) / 'heartbeat_test'
        subprocess.run(['cc', '-Wall', '-Wextra', '-O2',
                        str(ROOT / 'heartbeat_test.c'), '-o', str(cls.binary)], check=True)

    @classmethod
    def tearDownClass(cls):
        cls.scratch.cleanup()

    def test_protocol_and_heartbeat(self):
        # Fake master has a deliberately different clock (+2 seconds). The
        # returned timestamps must survive the wire; one-way HB latency cannot
        # substitute for this exchange.
        with tempfile.TemporaryDirectory(prefix='p2p-protocol-') as tmp:
            output = pathlib.Path(tmp) / 'slave.csv'
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as master:
                master.bind(('127.0.0.1', 0))
                master.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF,
                                  socket.inet_aton('127.0.0.1'))
                master.settimeout(0.1)
                slave = subprocess.Popen([str(self.binary), '--role', 'slave',
                                          '--node-id', 'slave1', '--duration', '2',
                                          '--output', str(output)])
                request = None
                try:
                    deadline = time.monotonic() + 1.5
                    while time.monotonic() < deadline:
                        master.sendto(b'HB 7 123.000000000', ('239.255.0.2', 6000))
                        try:
                            data, peer = master.recvfrom(512)
                        except socket.timeout:
                            continue
                        request = data.decode().split()
                        self.assertEqual(request[:2], ['SYNC', '7'])
                        t2 = time.monotonic() + 2
                        t3 = time.monotonic() + 2
                        master.sendto(f'SYNC 7 {request[2]} {t2:.9f} {t3:.9f}'.encode(), peer)
                        break
                    self.assertIsNotNone(request, 'slave never requested a two-way clock sample')
                    self.assertEqual(slave.wait(timeout=4), 0)
                finally:
                    if slave.poll() is None:
                        slave.terminate()
                        slave.wait(timeout=4)
            with output.open() as stream:
                rows = list(csv.DictReader(stream))
            hb = [r for r in rows if r['role'] == 'slave']
            sync = [r for r in rows if r['role'] == 'sync']
            self.assertTrue(hb, 'prior heartbeat reception must remain observable')
            self.assertEqual(hb[0]['seq'], '7')
            self.assertEqual(hb[0]['node_id'], 'slave1')
            self.assertEqual(len(sync), 1)
            self.assertEqual(float(sync[0]['t2']), float(f'{t2:.9f}'))
            self.assertEqual(float(sync[0]['t3']), float(f'{t3:.9f}'))
            self.assertLess(float(sync[0]['t1']), float(sync[0]['t4']))

    def test_master_preserves_heartbeat_and_replies(self):
        with tempfile.TemporaryDirectory(prefix='p2p-master-') as tmp:
            output = pathlib.Path(tmp) / 'master.csv'
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as receiver:
                receiver.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                receiver.bind(('', 6000))
                receiver.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP,
                                   socket.inet_aton('239.255.0.2') + socket.inet_aton('127.0.0.1'))
                receiver.settimeout(2)
                master = subprocess.Popen([str(self.binary), '--role', 'master',
                                           '--duration', '1', '--output', str(output)])
                try:
                    data, peer = receiver.recvfrom(512)
                    hb = data.decode().split()
                    self.assertEqual(hb[0], 'HB')
                    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as query:
                        query.settimeout(1)
                        t1 = time.monotonic() + 2
                        query.sendto(f'SYNC {hb[1]} {t1:.9f}'.encode(), peer)
                        reply, sender = query.recvfrom(512)
                        end = time.monotonic()
                    parts = reply.decode().split()
                    self.assertEqual(sender, peer)
                    self.assertEqual(parts[:2], ['SYNC', hb[1]])
                    self.assertEqual(float(parts[2]), float(f'{t1:.9f}'))
                    self.assertLessEqual(float(hb[2]), float(parts[3]))
                    self.assertLessEqual(float(parts[3]), float(parts[4]))
                    self.assertLessEqual(float(parts[4]), end)
                    self.assertEqual(master.wait(timeout=3), 0)
                finally:
                    if master.poll() is None:
                        master.terminate()
                        master.wait(timeout=3)
            with output.open() as stream:
                rows = list(csv.DictReader(stream))
            self.assertGreater(len(rows), 10)
            self.assertTrue(all(r['role'] == 'master' for r in rows))
            self.assertEqual([int(r['seq']) for r in rows], list(range(len(rows))))

    def test_hostile_sync_is_rejected_without_affecting_normal_reply(self):
        with tempfile.TemporaryDirectory(prefix='p2p-hostile-') as tmp:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as receiver:
                receiver.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                receiver.bind(('', 6000))
                receiver.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP,
                                   socket.inet_aton('239.255.0.2') + socket.inet_aton('127.0.0.1'))
                receiver.settimeout(2)
                master = subprocess.Popen([str(self.binary), '--duration', '3', '--output',
                                           str(pathlib.Path(tmp) / 'master.csv')],
                                          stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                try:
                    _, peer = receiver.recvfrom(512)
                    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as query:
                        query.settimeout(0.08)
                        for value in ('1e308', 'nan', 'inf', '-1', '1e999', '12 garbage',
                                      '9223372036854775808', '123' + ' ' * 200 + 'garbage'):
                            with self.subTest(value=value):
                                query.sendto(f'SYNC 1 {value}'.encode(), peer)
                                with self.assertRaises(socket.timeout):
                                    query.recvfrom(65535)
                        query.sendto(b'SYNC 2 123.000000000', peer)
                        reply, sender = query.recvfrom(512)
                        self.assertEqual(sender, peer)
                        parts = reply.decode().split()
                        self.assertEqual(parts[:3], ['SYNC', '2', '123.000000000'])
                        self.assertEqual(len(parts), 5)
                        self.assertLessEqual(float(parts[3]), float(parts[4]))
                    stdout, stderr = master.communicate(timeout=4)
                    self.assertEqual((master.returncode, stdout, stderr), (0, b'', b''))
                finally:
                    if master.poll() is None:
                        master.terminate()
                    master.communicate(timeout=3)

    def test_analyze_rejects_fifo_and_symlink_without_touching_input(self):
        for kind in ('fifo', 'symlink'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory(prefix='p2p-analysis-') as tmp:
                root = pathlib.Path(tmp)
                target = root / 'evidence.csv'
                target.write_bytes(b'prior evidence\n')
                path = root / 'input.csv'
                if kind == 'fifo':
                    os.mkfifo(path)
                else:
                    path.symlink_to(target)
                before = path.lstat()
                run = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'),
                                        '--analyze', str(path)], stdout=subprocess.PIPE,
                                       stderr=subprocess.PIPE, text=True, start_new_session=True)
                try:
                    try:
                        stdout, stderr = run.communicate(timeout=2)
                    except subprocess.TimeoutExpired:
                        self.fail('analysis blocked on nonregular input')
                finally:
                    import signal
                    try:
                        os.killpg(run.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    run.communicate(timeout=2)
                self.assertEqual((run.returncode, stdout, stderr),
                                 (1, '❌ INVALID: analysis input must be a regular file, not a symlink\n', ''))
                self.assertEqual(target.read_bytes(), b'prior evidence\n')
                after = path.lstat()
                self.assertEqual((after.st_ino, after.st_mode, after.st_mtime_ns),
                                 (before.st_ino, before.st_mode, before.st_mtime_ns))
                self.assertEqual(set(p.name for p in root.iterdir()), {'evidence.csv', 'input.csv'})

    def test_sigterm_to_harness_cancels_supervisor_and_children(self):
        import signal
        for stage in ('ready', 'master'):
            with self.subTest(stage=stage), tempfile.TemporaryDirectory(prefix='p2p-cancel-') as tmp:
                root = pathlib.Path(tmp)
                peer = root / 'peer'
                peer.write_text('''#!/usr/bin/env python3
import os, pathlib, signal, sys
node = sys.argv[sys.argv.index('--node-id') + 1] if '--node-id' in sys.argv else 'master'
pathlib.Path(os.environ['PID_LOG'], node).write_text(str(os.getpid()))
pathlib.Path(os.environ['PID_LOG'], 'supervisor').write_text(str(os.getppid()))
signal.signal(signal.SIGTERM, signal.SIG_IGN)
if '--ready' in sys.argv and os.environ['CANCEL_STAGE'] == 'master':
    print('READY', flush=True)
while True:
    signal.pause()
''')
                peer.chmod(0o755)
                compiler = root / 'cc'
                compiler.write_text('''#!/usr/bin/env python3
import os, shutil, sys
shutil.copyfile(os.environ['PEER_STUB'], sys.argv[sys.argv.index('-o') + 1])
os.chmod(sys.argv[sys.argv.index('-o') + 1], 0o755)
''')
                compiler.chmod(0o755)
                env = dict(os.environ, PATH=str(root) + os.pathsep + os.environ['PATH'],
                           PEER_STUB=str(peer), PID_LOG=str(root), CANCEL_STAGE=stage)
                run = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), '600',
                                        str(root / 'run.csv')], env=env, stdout=subprocess.PIPE,
                                       stderr=subprocess.PIPE, text=True, start_new_session=True)
                try:
                    marker = root / ('slave1' if stage == 'ready' else 'master')
                    deadline = time.monotonic() + 4
                    while not marker.exists() or not marker.stat().st_size:
                        self.assertLess(time.monotonic(), deadline)
                        time.sleep(0.01)
                    # Only the public shell PID receives TERM, not its process group.
                    run.terminate()
                    try:
                        stdout, stderr = run.communicate(timeout=7)
                    except subprocess.TimeoutExpired:
                        self.fail('harness ignored SIGTERM while waiting for supervisor')
                    self.assertEqual((run.returncode, stdout, stderr),
                                     (1, '❌ INVALID: cancelled\n', ''))
                    self.assertEqual((root / 'run.csv').read_bytes(), b'')
                    for name in ('supervisor', 'slave1', 'slave2', 'master'):
                        if (root / name).exists():
                            with self.assertRaises(ProcessLookupError, msg=name):
                                os.kill(int((root / name).read_text()), 0)
                finally:
                    try:
                        os.killpg(run.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    run.communicate(timeout=3)

    def test_real_harness_sigterm_has_exact_cancellation_output(self):
        self.check_real_cancellation()

    def test_second_signal_during_cleanup_handler_switch_reaps_peers(self):
        self.check_real_cancellation(second_signal=True)

    def check_real_cancellation(self, second_signal=False):
        import signal
        with tempfile.TemporaryDirectory(prefix='p2p-real-cancel-') as tmp:
            output = pathlib.Path(tmp) / 'run.csv'
            env = dict(os.environ)
            if second_signal:
                (pathlib.Path(tmp) / 'sitecustomize.py').write_text('''import os, signal
original = signal.signal
def switch(signum, handler):
    result = original(signum, handler)
    if signum == signal.SIGTERM and getattr(handler, '__name__', '') == 'defer_cancel':
        os.kill(os.getpid(), signal.SIGINT)
    return result
signal.signal = switch
''')
                env.update(PYTHONPATH=tmp, PYTHONDONTWRITEBYTECODE='1')
            run = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), '600', str(output)],
                                   env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                   text=True, start_new_session=True)
            try:
                deadline = time.monotonic() + 5
                while True:
                    # Observe only PID relationships, never process arguments or environment.
                    listing = subprocess.run(['ps', '-e', '-o', 'pid=,ppid='],
                                             capture_output=True, text=True, check=True)
                    pairs = [tuple(map(int, row.split())) for row in listing.stdout.splitlines()]
                    supervisors = [pid for pid, parent in pairs if parent == run.pid]
                    peers = [pid for pid, parent in pairs if parent in supervisors]
                    raw = [pathlib.Path(str(output) + '.' + node)
                           for node in ('master', 'slave1', 'slave2')]
                    if (len(supervisors) == 1 and len(peers) == 3 and
                            all(path.exists() and path.read_bytes().count(b'\n') >= 2
                                for path in raw)):
                        break
                    self.assertLess(time.monotonic(), deadline, 'real peers never started')
                    time.sleep(0.01)
                started = time.monotonic()
                run.terminate()  # Send only to the public harness PID.
                stdout, stderr = run.communicate(timeout=5)
                elapsed = time.monotonic() - started
                self.assertLess(elapsed, 5)
                self.assertEqual((run.returncode, stdout, stderr),
                                 (1, '❌ INVALID: cancelled\n', ''))
                self.assertEqual(output.read_bytes(), b'')
                for pid in supervisors + peers:
                    with self.assertRaises(ProcessLookupError, msg=str(pid)):
                        os.kill(pid, 0)
            finally:
                try:
                    os.killpg(run.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                run.communicate(timeout=3)

    def test_cancel_during_analysis_keeps_evidence_and_reaps_descendants(self):
        import signal
        for stage in ('read', 'write', 'analyze', 'publish'):
            with self.subTest(stage=stage), tempfile.TemporaryDirectory(prefix='p2p-analysis-cancel-') as tmp:
                root = pathlib.Path(tmp)
                output = root / 'run.csv'
                # Valid deterministic evidence for read-only reanalysis.
                with output.open('w') as stream:
                    writer = csv.writer(stream)
                    writer.writerow(FIELDS)
                    writer.writerow(['master', 'master', 1, 10, '', '', '', ''])
                    for node in ('slave1', 'slave2'):
                        writer.writerow(['slave', node, 1, 10, '', '', '', ''])
                        writer.writerow(['sync', node, 1, 10, 10, 10.0001, 10.0002, 10.0003])
                before = output.read_bytes()
                # Inject only latency through Python's startup hook, not a harness
                # branch or weakened measurement gate. No extra child processes.
                (root / 'sitecustomize.py').write_text('''import csv, os, pathlib, sys, time
root = pathlib.Path(os.environ['ANALYSIS_SCRATCH'])
def pause():
    (root / 'analysis.pid').write_text(str(os.getpid()))
    while not (root / 'release').exists():
        time.sleep(0.01)
if os.environ['ANALYSIS_STAGE'] == 'publish':
    original = sys.stdout.write
    def slow(text):
        if 'slave2: ' in text:
            pause()
        return original(text)
    sys.stdout.write = slow
elif os.environ['ANALYSIS_STAGE'] == 'write':
    original = csv.DictWriter.writerows
    def slow(self, rows):
        pause()
        return original(self, rows)
    csv.DictWriter.writerows = slow
else:
    original = csv.reader
    def slow(*args, **kwargs):
        pause()
        return original(*args, **kwargs)
    csv.reader = slow
''')
                env = dict(os.environ, PYTHONPATH=str(root), PYTHONDONTWRITEBYTECODE='1',
                           ANALYSIS_SCRATCH=str(root), ANALYSIS_STAGE=stage)
                args = ['--analyze', str(output)] if stage in ('analyze', 'publish') else ['1', str(output)]
                run = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), *args], env=env,
                                       stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                       text=True, start_new_session=True)
                try:
                    marker = root / 'analysis.pid'
                    deadline = time.monotonic() + 6
                    while not marker.exists() or not marker.stat().st_size:
                        self.assertLess(time.monotonic(), deadline, 'analysis hook not reached')
                        time.sleep(0.01)
                    supervisor = int(marker.read_text())
                    listing = subprocess.run(['ps', '-e', '-o', 'pid=,ppid='],
                                             capture_output=True, text=True, check=True)
                    self.assertFalse(any(int(row.split()[1]) == supervisor
                                         for row in listing.stdout.splitlines()), 'peers not reaped')
                    raw_before = {p.name: p.read_bytes() for p in root.glob('run.csv.*')}
                    started = time.monotonic()
                    run.terminate()
                    try:
                        stdout, stderr = run.communicate(timeout=2)
                    except subprocess.TimeoutExpired:
                        # Release injected latency to collect the broken result,
                        # without waiting 600s or leaving an orphan on RED.
                        (root / 'release').touch()
                        stdout, stderr = run.communicate(timeout=4)
                        self.fail(f'cancel ignored during {stage}: exit={run.returncode}, '
                                  f'stdout={stdout!r}, stderr={stderr!r}')
                    self.assertLess(time.monotonic() - started, 2)
                    self.assertEqual((run.returncode, stdout, stderr),
                                     (1, '❌ INVALID: cancelled\n', ''))
                    self.assertNotIn('PASS', stdout)
                    self.assertEqual({p.name: p.read_bytes() for p in root.glob('run.csv.*')}, raw_before)
                    if stage != 'write':
                        self.assertEqual(output.read_bytes(), before)
                    else:
                        self.assertNotEqual(output.read_bytes(), before, 'report must be incomplete')
                    with self.assertRaises(ProcessLookupError):
                        os.kill(supervisor, 0)
                finally:
                    try:
                        os.killpg(run.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    run.communicate(timeout=3)

    def test_cancelled_real_peers_exit_nonzero_without_missing_end_diagnostic(self):
        import signal
        for role in ('master', 'slave'):
            with self.subTest(role=role), tempfile.TemporaryDirectory(prefix='p2p-peer-cancel-') as tmp:
                output = pathlib.Path(tmp) / 'peer.csv'
                args = [str(self.binary), '--role', role, '--duration', '600',
                        '--session', 'cancel-peer', '--output', str(output)]
                if role == 'slave':
                    args += ['--managed', '--ready']
                peer = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                try:
                    deadline = time.monotonic() + 3
                    while not output.exists() or not output.stat().st_size:
                        self.assertLess(time.monotonic(), deadline)
                        time.sleep(0.01)
                    if role == 'slave':
                        with selectors.DefaultSelector() as selector:
                            selector.register(peer.stdout, selectors.EVENT_READ)
                            self.assertTrue(selector.select(timeout=2))
                        self.assertEqual(peer.stdout.readline(), 'READY\n')
                    peer.send_signal(signal.SIGTERM)
                    stdout, stderr = peer.communicate(timeout=3)
                    self.assertEqual((peer.returncode, stdout, stderr), (1, '', ''))
                finally:
                    if peer.poll() is None:
                        peer.kill()
                    peer.communicate(timeout=2)

    def test_stale_reply_does_not_consume_current_request(self):
        with tempfile.TemporaryDirectory(prefix='p2p-stale-') as tmp:
            output = pathlib.Path(tmp) / 'slave.csv'
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as master:
                master.bind(('127.0.0.1', 0))
                master.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF,
                                  socket.inet_aton('127.0.0.1'))
                master.settimeout(0.1)
                slave = subprocess.Popen([str(self.binary), '--role', 'slave',
                                          '--duration', '2', '--output', str(output)])
                try:
                    deadline = time.monotonic() + 1
                    while True:
                        master.sendto(b'HB 7 123', ('239.255.0.2', 6000))
                        try:
                            data, peer = master.recvfrom(512)
                            break
                        except socket.timeout:
                            self.assertLess(time.monotonic(), deadline)
                    request = data.decode().split()
                    stamp = time.monotonic()
                    stale = f'SYNC 6 {request[2]} {stamp:.9f} {stamp:.9f}'.encode()
                    master.sendto(stale, peer)
                    master.sendto(stale, peer)
                    valid = f'SYNC 7 {request[2]} {stamp:.9f} {stamp:.9f}'.encode()
                    master.sendto(valid, peer)
                    # A duplicate of the successful previous exchange is already
                    # queued when the next request starts.
                    master.sendto(valid, peer)
                    master.sendto(b'HB 8 124', ('239.255.0.2', 6000))
                    master.settimeout(1)
                    data, peer = master.recvfrom(512)
                    request = data.decode().split()
                    self.assertEqual(request[:2], ['SYNC', '8'])
                    stamp = time.monotonic()
                    master.sendto(f'SYNC 8 {request[2]} {stamp:.9f} {stamp:.9f}'.encode(), peer)
                    self.assertEqual(slave.wait(timeout=4), 0)
                finally:
                    if slave.poll() is None:
                        slave.terminate()
                        slave.wait(timeout=3)
            with output.open() as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual([r['seq'] for r in rows if r['role'] == 'sync'], ['7', '8'])

    def test_explicit_readiness_and_end_window(self):
        with tempfile.TemporaryDirectory(prefix='p2p-window-') as tmp:
            output = pathlib.Path(tmp) / 'slave.csv'
            slave = subprocess.Popen([str(self.binary), '--role', 'slave', '--duration', '1',
                                      '--session', 'window-test', '--managed', '--ready',
                                      '--output', str(output)], stdout=subprocess.PIPE, text=True)
            try:
                self.assertEqual(slave.stdout.readline(), 'READY\n')
                # Readiness is before the measurement window, not a slave expiry timer.
                time.sleep(1.2)
                self.assertIsNone(slave.poll())
                with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as master:
                    master.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF,
                                      socket.inet_aton('127.0.0.1'))
                    master.settimeout(0.1)
                    master.sendto(b'HB 99 123 foreign-session', ('239.255.0.2', 6000))
                    master.sendto(b'END foreign-session', ('239.255.0.2', 6000))
                    with self.assertRaises(socket.timeout):
                        master.recvfrom(512)
                    self.assertIsNone(slave.poll(), 'foreign END must not close this window')
                    master.sendto(b'END window-test', ('239.255.0.2', 6000))
                self.assertEqual(slave.wait(timeout=2), 0)
            finally:
                if slave.poll() is None:
                    slave.terminate()
                    slave.wait(timeout=3)
                slave.stdout.close()

    def test_two_simultaneous_runs_are_isolated(self):
        with tempfile.TemporaryDirectory(prefix='p2p-concurrent-') as tmp:
            paths = [pathlib.Path(tmp) / f'run{i}.csv' for i in range(2)]
            runs = [subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), '2', str(path)],
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                    for path in paths]
            try:
                for run, path in zip(runs, paths):
                    stdout, stderr = run.communicate(timeout=15)
                    # Scheduling can honestly fail the 0.5ms bound, but never completeness.
                    self.assertIn(run.returncode, (0, 1), stderr)
                    self.assertEqual(stderr, '')
                    self.assertNotIn('INVALID', stdout)
                    with path.open() as stream:
                        rows = list(csv.DictReader(stream))
                    expected = [r['seq'] for r in rows if r['role'] == 'master']
                    self.assertGreater(len(expected), 20)
                    for node in ('slave1', 'slave2'):
                        for role in ('slave', 'sync'):
                            self.assertEqual([r['seq'] for r in rows
                                              if r['role'] == role and r['node_id'] == node], expected)
            finally:
                for run in runs:
                    if run.poll() is None:
                        run.terminate()
                    run.communicate(timeout=5)

    def test_same_output_is_rejected_without_writing(self):
        with tempfile.TemporaryDirectory(prefix='p2p-lock-') as tmp:
            scripts = pathlib.Path(tmp) / 'p2p-sync'
            scripts.mkdir()
            for name in ('test_heartbeat.sh', 'heartbeat_test.c'):
                (scripts / name).write_bytes((ROOT / name).read_bytes())
            results = scripts.parent / 'results'
            results.mkdir()
            output = results / 'p2p-heartbeat.csv'
            for suffix in ('', '.master', '.slave1', '.slave2'):
                pathlib.Path(str(output) + suffix).write_text('prior evidence\n')
            before = {p: p.read_bytes() for p in results.iterdir()}
            for suffix in ('', '.master', '.slave1', '.slave2'):
                for explicit in (False, True):
                    with self.subTest(suffix=suffix, explicit=explicit):
                        with open(str(output) + suffix) as lock:
                            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                            command = ['bash', str(scripts / 'test_heartbeat.sh'), '1']
                            if explicit:
                                command.append(str(output))
                            result = subprocess.run(command, capture_output=True, text=True, timeout=5)
                        self.assertEqual((result.returncode, result.stdout, result.stderr),
                                         (1, '', 'Output CSV is already in use\n'))
                        self.assertEqual({p: p.read_bytes() for p in results.iterdir()}, before)

    def test_overlapping_output_families_are_rejected(self):
        with tempfile.TemporaryDirectory(prefix='p2p-overlap-') as tmp:
            output = pathlib.Path(tmp) / 'run.csv'
            first = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), '2', str(output)],
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            try:
                raw = pathlib.Path(str(output) + '.slave1')
                deadline = time.monotonic() + 3
                while not raw.exists() or not raw.stat().st_size:
                    self.assertLess(time.monotonic(), deadline)
                    time.sleep(0.01)
                second = subprocess.run(['bash', str(ROOT / 'test_heartbeat.sh'), '1', str(raw)],
                                        capture_output=True, text=True, timeout=5)
                self.assertEqual((second.returncode, second.stdout, second.stderr),
                                 (1, '', 'Output CSV is already in use\n'))
                stdout, stderr = first.communicate(timeout=10)
                self.assertIn(first.returncode, (0, 1))
                self.assertEqual(stderr, '')
                self.assertNotIn('INVALID', stdout)
                with output.open() as stream:
                    rows = list(csv.DictReader(stream))
                expected = [r['seq'] for r in rows if r['role'] == 'master']
                self.assertGreater(len(expected), 20)
                for node in ('slave1', 'slave2'):
                    for role in ('slave', 'sync'):
                        self.assertEqual([r['seq'] for r in rows
                                          if r['role'] == role and r['node_id'] == node], expected)
            finally:
                if first.poll() is None:
                    first.terminate()
                first.communicate(timeout=5)

    def test_nonregular_artifacts_are_rejected_before_writing(self):
        for suffix in ('', '.master', '.slave1', '.slave2'):
            for kind in ('fifo', 'symlink'):
                with self.subTest(suffix=suffix, kind=kind), tempfile.TemporaryDirectory(
                        prefix='p2p-unsafe-') as tmp:
                    output = pathlib.Path(tmp) / 'run.csv'
                    target = pathlib.Path(tmp) / 'evidence'
                    target.write_text('prior evidence\n')
                    bad = pathlib.Path(str(output) + suffix)
                    if kind == 'fifo':
                        os.mkfifo(bad)
                    else:
                        bad.symlink_to(target)
                    before = {p: p.read_bytes() for p in pathlib.Path(tmp).iterdir()
                              if p.is_file() and not p.is_symlink()}
                    run = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), '1', str(output)],
                                           stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                           text=True, start_new_session=True)
                    try:
                        stdout, stderr = run.communicate(timeout=3)
                        self.assertEqual((run.returncode, stdout, stderr),
                                         (1, '', 'Output artifacts must be regular files, not symlinks\n'))
                        self.assertEqual({p: p.read_bytes() for p in pathlib.Path(tmp).iterdir()
                                          if p.is_file() and not p.is_symlink()}, before)
                    finally:
                        if run.returncode is None or run.stdout is not None and not run.stdout.closed:
                            import signal
                            try:
                                os.killpg(run.pid, signal.SIGKILL)
                            except ProcessLookupError:
                                pass
                            run.communicate(timeout=2)

    def test_supervisor_stalls_remain_bounded(self):
        for ready in (False, True):
            with self.subTest(ready=ready), tempfile.TemporaryDirectory(
                    prefix='p2p-stalled-') as tmp:
                root = pathlib.Path(tmp)
                peer = root / 'peer'
                peer.write_text("""#!/usr/bin/env python3
import os, pathlib, signal, sys
if '--role' in sys.argv and sys.argv[sys.argv.index('--role') + 1] == 'master':
    sys.exit(0)
node = sys.argv[sys.argv.index('--node-id') + 1]
pathlib.Path(os.environ['PID_LOG'], node).write_text(str(os.getpid()))
signal.signal(signal.SIGTERM, signal.SIG_IGN)
if os.environ['PRINT_READY'] == 'True':
    print('READY', flush=True)
while True:
    signal.pause()
""")
                peer.chmod(0o755)
                compiler = root / 'cc'
                compiler.write_text("""#!/usr/bin/env python3
import os, shutil, sys
target = sys.argv[sys.argv.index('-o') + 1]
shutil.copyfile(os.environ['PEER_STUB'], target)
os.chmod(target, 0o755)
""")
                compiler.chmod(0o755)
                env = dict(os.environ, PATH=str(root) + os.pathsep + os.environ['PATH'],
                           PEER_STUB=str(peer), PID_LOG=str(root), PRINT_READY=str(ready))
                output = root / 'run.csv'
                result = subprocess.Popen(['bash', str(ROOT / 'test_heartbeat.sh'), '1',
                                           str(output)], env=env, stdout=subprocess.PIPE,
                                          stderr=subprocess.PIPE, text=True, start_new_session=True)
                try:
                    stdout, stderr = result.communicate(timeout=11)
                finally:
                    if result.returncode is None or not result.stdout.closed:
                        import signal
                        try:
                            os.killpg(result.pid, signal.SIGKILL)
                        except ProcessLookupError:
                            pass
                        result.communicate(timeout=2)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(stderr, '')
                if ready:
                    self.assertTrue(stdout.startswith('❌ INVALID: Command '))
                    self.assertTrue(stdout.endswith(' timed out after 5 seconds\n'))
                else:
                    self.assertEqual(stdout, '❌ INVALID: slave1: readiness failed\n')
                self.assertEqual(output.read_bytes(), b'')
                for node in (('slave1', 'slave2') if ready else ('slave1',)):
                    with self.assertRaises(ProcessLookupError):
                        os.kill(int((root / node).read_text()), 0)

    def test_reused_raw_artifacts_do_not_keep_old_tail(self):
        # Linux fopen(/dev/fd/N, 'w') truncates; some /dev/fd variants only
        # duplicate the descriptor, so the supervisor must truncate under lock.
        with tempfile.TemporaryDirectory(prefix='p2p-reused-') as tmp:
            output = pathlib.Path(tmp) / 'run.csv'
            for node in ('master', 'slave1', 'slave2'):
                pathlib.Path(str(output) + '.' + node).write_text('OLD' * 100000)
            result = subprocess.run(['bash', str(ROOT / 'test_heartbeat.sh'), '1',
                                     str(output)], capture_output=True, text=True, timeout=25)
            self.assertIn(result.returncode, (0, 1))
            self.assertNotIn('INVALID', result.stdout + result.stderr)
            for node in ('master', 'slave1', 'slave2'):
                raw = pathlib.Path(str(output) + '.' + node).read_text()
                self.assertNotIn('OLD', raw)
                self.assertTrue(raw.startswith(','.join(FIELDS) + '\n'))
                self.assertGreater(raw.count('\n'), 20)
                if node == 'master':
                    master_samples = raw.count('\n') - 1
                else:
                    self.assertEqual(raw.count('\n') - 1, 2 * master_samples)

    def test_ready_can_arrive_in_chunks(self):
        with tempfile.TemporaryDirectory(prefix='p2p-ready-chunks-') as tmp:
            root = pathlib.Path(tmp)
            peer = root / 'peer'
            peer.write_text('''#!/usr/bin/env python3
import os, sys, time
if '--ready' in sys.argv:
    os.write(1, b'RE')
    time.sleep(0.05)
    os.write(1, b'ADY\\n')
sys.exit(1 if '--role' in sys.argv and sys.argv[sys.argv.index('--role') + 1] == 'master' else 0)
''')
            peer.chmod(0o755)
            compiler = root / 'cc'
            compiler.write_text('''#!/usr/bin/env python3
import os, shutil, sys
shutil.copyfile(os.environ['PEER_STUB'], sys.argv[sys.argv.index('-o') + 1])
os.chmod(sys.argv[sys.argv.index('-o') + 1], 0o755)
''')
            compiler.chmod(0o755)
            env = dict(os.environ, PATH=str(root) + os.pathsep + os.environ['PATH'], PEER_STUB=str(peer))
            result = subprocess.run(['bash', str(ROOT / 'test_heartbeat.sh'), '1',
                                     str(root / 'run.csv')], env=env,
                                    capture_output=True, text=True, timeout=7)
            self.assertEqual((result.returncode, result.stdout, result.stderr),
                             (1, '❌ INVALID: master failed\n', ''))

    def test_requested_duration_reaches_managed_slaves(self):
        with tempfile.TemporaryDirectory(prefix='p2p-duration-') as tmp:
            root = pathlib.Path(tmp)
            # Controlled compiler produces a public argv-recording peer, no 620s wait.
            peer = root / 'peer'
            peer.write_text("""#!/usr/bin/env python3
import json, os, pathlib, sys
args = sys.argv[1:]
node = args[args.index('--node-id') + 1] if '--node-id' in args else 'master'
pathlib.Path(os.environ['ARG_LOG'], node).write_text(json.dumps(args))
if '--ready' in args:
    print('READY', flush=True)
sys.exit(1 if node == 'master' else 0)
""")
            peer.chmod(0o755)
            compiler = root / 'cc'
            compiler.write_text("""#!/usr/bin/env python3
import os, shutil, sys
shutil.copyfile(os.environ['PEER_STUB'], sys.argv[sys.argv.index('-o') + 1])
os.chmod(sys.argv[sys.argv.index('-o') + 1], 0o755)
""")
            compiler.chmod(0o755)
            env = dict(os.environ, PATH=str(root) + os.pathsep + os.environ['PATH'],
                       PEER_STUB=str(peer), ARG_LOG=str(root))
            result = subprocess.run(['bash', str(ROOT / 'test_heartbeat.sh'), '620',
                                     str(root / 'run.csv')], env=env,
                                    capture_output=True, text=True, timeout=5)
            self.assertEqual((result.returncode, result.stdout, result.stderr),
                             (1, '❌ INVALID: master failed\n', ''))
            import json
            for node in ('master', 'slave1', 'slave2'):
                args = json.loads((root / node).read_text())
                self.assertIn('--duration', args, node)
                self.assertEqual(args[args.index('--duration') + 1], '620')
            self.assertEqual((root / 'run.csv').read_bytes(), b'')

    def test_managed_missing_end_fails_on_isolated_fifo(self):
        with tempfile.TemporaryDirectory(prefix='p2p-fifo-end-') as tmp:
            output = pathlib.Path(tmp) / 'slave.csv'
            os.mkfifo(output)
            reader = os.open(output, os.O_RDONLY | os.O_NONBLOCK)
            slave = subprocess.Popen([str(self.binary), '--role', 'slave', '--duration', '1',
                                      '--managed', '--session', 'missing-end', '--ready',
                                      '--output', str(output)], stdout=subprocess.PIPE,
                                     stderr=subprocess.PIPE, text=True)
            try:
                stdout, stderr = slave.communicate(timeout=13)
                self.assertEqual(slave.returncode, 1)
                self.assertEqual(stdout, 'READY\n')
                self.assertEqual(stderr, 'Missing managed END\n')
            finally:
                if slave.poll() is None:
                    slave.kill()
                    slave.communicate(timeout=2)
                contents = os.read(reader, 4096).decode()
                os.close(reader)
            self.assertEqual(contents, ','.join(FIELDS) + '\n')

    def test_reply_received_after_deadline_is_not_recorded(self):
        with tempfile.TemporaryDirectory(prefix='p2p-deadline-') as tmp:
            wrapper = pathlib.Path(tmp) / 'delayed.c'
            binary = pathlib.Path(tmp) / 'delayed'
            wrapper.write_text('''#include <sys/socket.h>
#include <unistd.h>
#include <string.h>
static ssize_t delayed_recvfrom(int fd, void *buf, size_t len, int flags,
                               struct sockaddr *addr, socklen_t *alen) {
    ssize_t n = recvfrom(fd, buf, len, flags, addr, alen);
    if (n >= 5 && memcmp(buf, "SYNC ", 5) == 0) usleep(40000);
    return n;
}
#define recvfrom delayed_recvfrom
''' + f'#include "{ROOT / "heartbeat_test.c"}"\n')
            subprocess.run(['cc', '-Wall', '-Wextra', '-Werror', '-O2', str(wrapper),
                            '-o', str(binary)], check=True)
            output = pathlib.Path(tmp) / 'slave.csv'
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as master:
                master.bind(('127.0.0.1', 0))
                master.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF,
                                  socket.inet_aton('127.0.0.1'))
                master.settimeout(1)
                slave = subprocess.Popen([str(binary), '--role', 'slave', '--duration', '1',
                                          '--ready', '--output', str(output)],
                                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                try:
                    with selectors.DefaultSelector() as selector:
                        selector.register(slave.stdout, selectors.EVENT_READ)
                        self.assertTrue(selector.select(timeout=2))
                    self.assertEqual(slave.stdout.readline(), 'READY\n')
                    master.sendto(b'HB 7 123', ('239.255.0.2', 6000))
                    data, peer = master.recvfrom(512)
                    stamp = time.monotonic()
                    master.sendto(data + f' {stamp:.9f} {stamp:.9f}'.encode(), peer)
                    stdout, stderr = slave.communicate(timeout=3)
                    self.assertEqual((slave.returncode, stdout, stderr), (0, '', ''))
                finally:
                    if slave.poll() is None:
                        slave.kill()
                        slave.communicate(timeout=2)
                with output.open() as stream:
                    rows = list(csv.DictReader(stream))
                self.assertEqual([(r['role'], r['seq']) for r in rows], [('slave', '7')])

    def test_csv_row_width_is_strict(self):
        for change in (lambda r: r.append('extra'), lambda r: r.pop(), lambda r: r.clear()):
            result = self.analyze([(10, 10.0001, 10.0002, 10.0003)], corrupt_row=change)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout, '❌ INVALID: expected exactly 8 CSV columns per row\n')

    def analyze(self, samples, remove=None, duplicate_sync=False, corrupt_row=None):
        rows = [['master', 'master', 1 + i, 10, '', '', '', '']
                for i in range(len(samples))]
        for node in ('slave1', 'slave2'):
            for i, times in enumerate(samples):
                rows.append(['slave', node, 1 + i, 10.1, '', '', '', ''])
                rows.append(['sync', node, 1 + i, 10.1, *times])
        if corrupt_row:
            corrupt_row(rows[0])
        if remove:
            rows = [r for r in rows if not remove(r)]
        if duplicate_sync:
            rows.append(next(r.copy() for r in rows if r[0] == 'sync'))
        with tempfile.TemporaryDirectory(prefix='p2p-csv-') as tmp:
            path = pathlib.Path(tmp) / 'input.csv'
            with path.open('w') as stream:
                writer = csv.writer(stream)
                writer.writerow(FIELDS)
                writer.writerows(rows)
            before = path.read_bytes()
            result = subprocess.run(['bash', str(ROOT / 'test_heartbeat.sh'),
                                     '--analyze', str(path)], capture_output=True, text=True)
            self.assertEqual(path.read_bytes(), before, 'analysis must not modify raw evidence')
        self.assertEqual(result.stderr, '')
        return result

    def test_decisive_failure_diagnostic_names_lower_bound_and_sequence(self):
        # Worst upper bound is inconclusive seq=1, but seq=2 proves failure.
        result = self.analyze([(10, 10.01, 10.0101, 10.0201),
                               (11, 11.0021, 11.0022, 11.0003)])
        self.assertEqual(result.returncode, 1)
        self.assertNotIn('INCONCLUSIVE', result.stdout)
        self.assertEqual(result.stdout, ''.join(
            f'{node}: ❌ FAIL samples=2 offset_ms=0.000 uncertainty_ms=10.002 '
            'bound_ms=10.002 target_ms=0.500 failing_seq=2 lower_bound_ms=1.898000\n'
            for node in ('slave1', 'slave2')))

    def test_offset_uncertainty_and_fail_closed(self):
        # t1/t4 slave, t2/t3 master. 0 offset, 0.1ms each way.
        result = self.analyze([(10, 10.0001, 10.0002, 10.0003)])
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertEqual(result.stdout, ''.join(
            f'{node}: ✅ PASS samples=1 offset_ms=0.000 uncertainty_ms=0.102 '
            'bound_ms=0.102 target_ms=0.500\n' for node in ('slave1', 'slave2')))
        for times, label in [
            ((10, 10.0021, 10.0022, 10.0003), '❌ FAIL'),
            ((10, 9.9981, 9.9982, 10.0003), '❌ FAIL'),
            ((10, 10.001, 10.0011, 10.0021), 'INCONCLUSIVE'),
            # Asymmetric delay: midpoint inside target, interval crosses it.
            ((10, 10.0008, 10.0009, 10.001), 'INCONCLUSIVE'),
            ((10, float('nan'), 10.0002, 10.0003), 'INVALID'),
            ((10, 10.0002, 10.0001, 10.0003), 'INVALID'),
        ]:
            with self.subTest(times=times):
                result = self.analyze([times])
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(label, result.stdout)
                self.assertNotIn('✅ PASS', result.stdout)
        result = self.analyze([(10, 10.0001, 10.0002, 10.0003),
                               (11, 11.001, 11.0011, 11.0021)])
        self.assertEqual(result.returncode, 1)
        self.assertIn('INCONCLUSIVE samples=2', result.stdout)
        self.assertNotIn('✅ PASS', result.stdout)
        boundary = self.analyze([(10, 10.000498, 10.000598, 10.000600)])
        self.assertEqual(boundary.returncode, 0, boundary.stdout)
        self.assertEqual(boundary.stdout, ''.join(
            f'{node}: ✅ PASS samples=1 offset_ms=0.248 uncertainty_ms=0.252 '
            'bound_ms=0.500 target_ms=0.500\n' for node in ('slave1', 'slave2')))
        dropped = self.analyze([(10, 10.0001, 10.0002, 10.0003)] * 2,
                               lambda r: r[0] == 'slave' and r[1] == 'slave1' and r[2] == 2)
        self.assertEqual(dropped.returncode, 1, dropped.stdout)
        self.assertIn('INVALID', dropped.stdout)
        duplicate = self.analyze([(10, 10.0001, 10.0002, 10.0003)], duplicate_sync=True)
        self.assertEqual(duplicate.returncode, 1)
        self.assertIn('INVALID', duplicate.stdout)
        for corrupt in (lambda r: r.__setitem__(3, 'nan'),
                        lambda r: r.__setitem__(2, 'not-a-sequence')):
            with tempfile.TemporaryDirectory(prefix='p2p-invalid-') as tmp:
                path = pathlib.Path(tmp) / 'invalid.csv'
                rows = [['master', 'master', '1', '10', '', '', '', ''],
                        ['slave', 'slave1', '1', '10.1', '', '', '', '']]
                corrupt(rows[0])
                with path.open('w') as stream:
                    writer = csv.writer(stream)
                    writer.writerow(FIELDS)
                    writer.writerows(rows)
                result = subprocess.run(['bash', str(ROOT / 'test_heartbeat.sh'), '--analyze', str(path)],
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, 1)
                self.assertIn('INVALID', result.stdout)
        for remove in (lambda r: True, lambda r: r[1] == 'slave2',
                       lambda r: r[0] == 'sync', lambda r: r[0] == 'master',
                       lambda r: r[0] == 'slave'):
            result = self.analyze([(10, 10.0001, 10.0002, 10.0003)], remove)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('INVALID', result.stdout)
            self.assertNotIn('✅ PASS', result.stdout)


if __name__ == '__main__':
    unittest.main()
