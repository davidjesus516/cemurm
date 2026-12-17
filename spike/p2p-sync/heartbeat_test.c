/* S2 P2P Sync — heartbeat + four-timestamp clock-offset test.
 * HB remains multicast every 20ms. Each slave uses a separate ephemeral UDP
 * socket for SYNC seq t1 -> SYNC seq t1 t2 t3; it records t4 immediately on
 * receipt. t1/t4 use the slave clock; t2/t3 use the master clock. Queuing and
 * asymmetric transit remain inside the RTT uncertainty, not clock offset.
 * CSV keeps heartbeat rows and adds role=sync rows with the four raw times.
 * This estimates offset, not clock-rate drift; it does not discipline clocks.
 *
 * CSV: role,node_id,seq,timestamp,t1,t2,t3,t4
 *
 * Uso maestro:   heartbeat_test --role master --duration 600 --output out.master.csv
 * Uso esclavo:   heartbeat_test --role slave --master-ip 127.0.0.1 --duration 600 \
 *                                   --output out.slave.csv --node-id slave1
 *
 * El script test_heartbeat.sh lanza 1 master + 2 slaves y combina los CSVs.
 * La interfaz multicast por defecto es loopback (127.0.0.1); para probar
 * entre máquinas: --iface <ip-de-LAN>.
 */

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <signal.h>
#include <arpa/inet.h>
#include <sys/socket.h>
#include <sys/select.h>
#include <netinet/in.h>
#include <time.h>
#include <math.h>

/* Fixed-point wire timestamps: nonnegative, at most signed 64-bit seconds. */
#define MAX_WIRE_SECONDS 0x1p63

#define MCAST_ADDR "239.255.0.2"
#define MCAST_PORT 6000
#define INTERVAL_US 20000 /* 20 ms */

static volatile sig_atomic_t running = 1;
static void handle_signal(int sig) { (void)sig; running = 0; }

static double now_seconds(void)
{
	struct timespec ts;
	clock_gettime(CLOCK_MONOTONIC, &ts);
	return ts.tv_sec + ts.tv_nsec / 1e9;
}

int main(int argc, char *argv[])
{
	const char *role = "master";
	int duration = 600;
	const char *output = "heartbeat.csv";
	const char *master_ip = "127.0.0.1";
	const char *node_id = "master";
	const char *iface = "127.0.0.1";
	const char *session = "";
	int managed = 0, ready = 0;

	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "--role") == 0 && i + 1 < argc)
			role = argv[++i];
		else if (strcmp(argv[i], "--duration") == 0 && i + 1 < argc)
			duration = atoi(argv[++i]);
		else if (strcmp(argv[i], "--output") == 0 && i + 1 < argc)
			output = argv[++i];
		else if (strcmp(argv[i], "--master-ip") == 0 && i + 1 < argc)
			master_ip = argv[++i];
		else if (strcmp(argv[i], "--node-id") == 0 && i + 1 < argc)
			node_id = argv[++i];
		else if (strcmp(argv[i], "--iface") == 0 && i + 1 < argc)
			iface = argv[++i];
		else if (strcmp(argv[i], "--session") == 0 && i + 1 < argc)
			session = argv[++i];
		else if (strcmp(argv[i], "--managed") == 0)
			managed = 1;
		else if (strcmp(argv[i], "--ready") == 0)
			ready = 1;
		else if (strcmp(argv[i], "--help") == 0) {
			puts("Usage: heartbeat_test [--role master|slave] [--duration seconds]"
			     " [--output path] [--master-ip ip] [--node-id id] [--iface ip]"
			     " [--session token] [--managed] [--ready]");
			puts("--session: isolate multicast runs (1-63 non-whitespace characters).\n"
			     "--managed: requires --session; missing END fails after duration + 10s.\n"
			     "--ready: slave prints READY after joining multicast.\n"
			     "INT/TERM: exit 1 without a missing-END diagnostic; cancelled masters do not send END.\n"
			     "SYNC requests require a finite timestamp in [0, 2^63) seconds; malformed requests are ignored.");
			return 0;
		}
	}
	if (strlen(session) > 63 || strpbrk(session, " \t\r\n") || (managed && !*session)) {
		fprintf(stderr, "Invalid session token (required for --managed)\n");
		return 1;
	}

	signal(SIGINT, handle_signal);
	signal(SIGTERM, handle_signal);

	FILE *csv = fopen(output, "w");
	if (!csv) { perror("fopen output"); return 1; }
	/* Analysis reserves 2us for timestamp quantization/resolution. */
	struct timespec resolution;
	if (clock_getres(CLOCK_MONOTONIC, &resolution) < 0 ||
	    resolution.tv_sec != 0 || resolution.tv_nsec > 1000) {
		fprintf(stderr, "CLOCK_MONOTONIC resolution must be <= 1us\n");
		fclose(csv); return 1;
	}
	fprintf(csv, "role,node_id,seq,timestamp,t1,t2,t3,t4\n");
	fflush(csv);

	int sock = socket(AF_INET, SOCK_DGRAM, 0);
	if (sock < 0) { perror("socket"); fclose(csv); return 1; }

	int reuse = 1;
	setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, &reuse, sizeof(reuse));

	struct in_addr if_addr;
	if_addr.s_addr = inet_addr(iface);

	if (strcmp(role, "master") == 0) {
		/* Bind an ephemeral unicast endpoint advertised by each HB source. */
		struct sockaddr_in local = {0};
		local.sin_family = AF_INET;
		local.sin_addr = if_addr;
		if (bind(sock, (struct sockaddr *)&local, sizeof(local)) < 0) {
			perror("bind master"); close(sock); fclose(csv); return 1;
		}
		int ttl = 1;
		setsockopt(sock, IPPROTO_IP, IP_MULTICAST_TTL, &ttl, sizeof(ttl));
		int loop = 1; /* los esclavos del propio host también deben recibir */
		setsockopt(sock, IPPROTO_IP, IP_MULTICAST_LOOP, &loop, sizeof(loop));
		setsockopt(sock, IPPROTO_IP, IP_MULTICAST_IF, &if_addr, sizeof(if_addr));

		struct sockaddr_in dst;
		memset(&dst, 0, sizeof(dst));
		dst.sin_family = AF_INET;
		dst.sin_addr.s_addr = inet_addr(MCAST_ADDR);
		dst.sin_port = htons(MCAST_PORT);

		int seq = 0;
		double end = now_seconds() + (double)duration;
		while (running && now_seconds() < end) {
			double ts = now_seconds();
			char msg[160];
			int len = snprintf(msg, sizeof(msg), "HB %d %.9f %s", seq, ts, session);
			if (sendto(sock, msg, (size_t)len, 0, (struct sockaddr *)&dst, sizeof(dst)) < 0) {
				perror("send HB"); close(sock); fclose(csv); return 1;
			}
			fprintf(csv, "master,%s,%d,%.9f,,,,\n", node_id, seq, ts);
			fflush(csv);
			seq++;
			/* Service both slaves without sleeping through their requests. */
			double next = ts + INTERVAL_US / 1e6;
			while (running && now_seconds() < next) {
				double remaining = next - now_seconds();
				if (remaining <= 0) break;
				struct timeval wait = {0, (long)(remaining * 1e6)};
				fd_set readfds;
				FD_ZERO(&readfds); FD_SET(sock, &readfds);
				if (select(sock + 1, &readfds, NULL, NULL, &wait) <= 0) break;
				char request[128], reply[192];
				struct sockaddr_in peer;
				socklen_t plen = sizeof(peer);
				ssize_t n = recvfrom(sock, request, sizeof(request) - 1, 0,
				                     (struct sockaddr *)&peer, &plen);
				double t2 = now_seconds();
				/* A full buffer may be a truncated datagram, never parse its prefix. */
				if (n <= 0 || (size_t)n >= sizeof(request) - 1 ||
				    memchr(request, '\0', (size_t)n)) continue;
				request[n] = '\0';
				int sample;
				double t1;
				char trailing;
				if (sscanf(request, "SYNC %d %lf %c", &sample, &t1, &trailing) != 2 ||
				    !isfinite(t1) || t1 < 0 || t1 >= MAX_WIRE_SECONDS) continue;
				double t3 = now_seconds();
				int size = snprintf(reply, sizeof(reply), "SYNC %d %.9f %.9f %.9f",
				                    sample, t1, t2, t3);
				/* snprintf returns the required length, not bytes in reply. */
				if (size < 0 || (size_t)size >= sizeof(reply)) continue;
				if (sendto(sock, reply, (size_t)size, 0, (struct sockaddr *)&peer, plen) < 0) {
					perror("send SYNC"); close(sock); fclose(csv); return 1;
				}
			}
		}
		/* Cancellation is not completion of the measurement window. */
		if (!running) { close(sock); fclose(csv); return 1; }
		/* Explicit end of the master's measurement window. Slaves were ready
		 * before seq=0 and remain alive through this final datagram. */
		char end_message[80];
		int end_size = snprintf(end_message, sizeof(end_message), "END %s", session);
		if (sendto(sock, end_message, (size_t)end_size, 0,
		           (struct sockaddr *)&dst, sizeof(dst)) < 0) {
			perror("send END"); close(sock); fclose(csv); return 1;
		}
	} else {
		/* Esclavo: unirse al grupo multicast y recibir heartbeats */
		struct sockaddr_in addr;
		memset(&addr, 0, sizeof(addr));
		addr.sin_family = AF_INET;
		addr.sin_addr.s_addr = htonl(INADDR_ANY);
		addr.sin_port = htons(MCAST_PORT);
		if (bind(sock, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
			perror("bind"); close(sock); fclose(csv); return 1;
		}

		struct ip_mreq mreq;
		memset(&mreq, 0, sizeof(mreq));
		mreq.imr_multiaddr.s_addr = inet_addr(MCAST_ADDR);
		mreq.imr_interface.s_addr = if_addr.s_addr;
		if (setsockopt(sock, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mreq, sizeof(mreq)) < 0) {
			perror("setsockopt IP_ADD_MEMBERSHIP"); close(sock); fclose(csv); return 1;
		}

		char buf[128];
		struct sockaddr_in src;
		socklen_t slen = sizeof(src);
		struct timeval tv = {0, 200000};
		setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));

		int sync_sock = socket(AF_INET, SOCK_DGRAM, 0);
		if (sync_sock < 0) { perror("socket SYNC"); close(sock); fclose(csv); return 1; }
		if (ready) { puts("READY"); fflush(stdout); }
		int ended = 0;
		double end = now_seconds() + (double)duration + (managed ? 10.0 : 0.0);
		while (running && now_seconds() < end) {
			ssize_t n = recvfrom(sock, buf, sizeof(buf) - 1, 0,
					     (struct sockaddr *)&src, &slen);
			if (n > 0) {
				buf[n] = '\0';
				int seq;
				double ts;
				char token[64] = "";
				if (src.sin_addr.s_addr != inet_addr(master_ip)) continue;
				if (managed && sscanf(buf, "END %63s", token) == 1 &&
				    strcmp(token, session) == 0) { ended = 1; break; }
				token[0] = '\0';
				if (sscanf(buf, "HB %d %lf %63s", &seq, &ts, token) >= 2 &&
				    strcmp(token, session) == 0) {
					double local = now_seconds();
					fprintf(csv, "slave,%s,%d,%.9f,,,,\n", node_id, seq, local);
					double t1 = now_seconds();
					char request[128], reply[192];
					int len = snprintf(request, sizeof(request), "SYNC %d %.9f", seq, t1);
					if (sendto(sync_sock, request, (size_t)len, 0,
					           (struct sockaddr *)&src, slen) < 0) {
						perror("send SYNC"); close(sync_sock); close(sock); fclose(csv); return 1;
					}
					/* Ignore stale/duplicate replies until this request's fixed
					 * deadline; an unrelated datagram never consumes the request
					 * and never extends its uncertainty window. */
					double deadline = t1 + INTERVAL_US / 1e6;
					while (running) {
						double remaining = deadline - now_seconds();
						if (remaining <= 0) break;
						struct timeval wait = {0, (long)(remaining * 1e6)};
						fd_set readfds;
						FD_ZERO(&readfds); FD_SET(sync_sock, &readfds);
						if (select(sync_sock + 1, &readfds, NULL, NULL, &wait) <= 0) break;
						struct sockaddr_in peer;
						socklen_t plen = sizeof(peer);
						ssize_t size = recvfrom(sync_sock, reply, sizeof(reply) - 1, 0,
						                        (struct sockaddr *)&peer, &plen);
						double t4 = now_seconds();
						/* select readiness does not bound scheduling/recv delay. */
						if (t4 > deadline) break;
						if (size <= 0) continue;
						reply[size] = '\0';
						int sample;
						double echoed, t2, t3;
						if (peer.sin_addr.s_addr == src.sin_addr.s_addr && peer.sin_port == src.sin_port &&
						    sscanf(reply, "SYNC %d %lf %lf %lf", &sample, &echoed, &t2, &t3) == 4 &&
						    sample == seq && echoed - t1 < 1e-9 && t1 - echoed < 1e-9) {
							fprintf(csv, "sync,%s,%d,%.9f,%.9f,%.9f,%.9f,%.9f\n",
							        node_id, seq, t4, t1, t2, t3, t4);
							break;
						}
					}
					fflush(csv);
				}
			}
		}
		close(sync_sock);
		if (managed && !ended) {
			/* The supervisor reports cancellation; only natural expiry is missing END. */
			if (running) fprintf(stderr, "Missing managed END\n");
			close(sock); fclose(csv); return 1;
		}
	}

	close(sock);
	fclose(csv);
	return running ? 0 : 1;
}
