#!/usr/bin/env python3
"""Public CSV/protocol regressions; stdlib only, all scratch in system temp."""
import csv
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

    def analyze(self, samples, remove=None, duplicate_sync=False):
        rows = [['master', 'master', 1 + i, 10, '', '', '', '']
                for i in range(len(samples))]
        for node in ('slave1', 'slave2'):
            for i, times in enumerate(samples):
                rows.append(['slave', node, 1 + i, 10.1, '', '', '', ''])
                rows.append(['sync', node, 1 + i, 10.1, *times])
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
