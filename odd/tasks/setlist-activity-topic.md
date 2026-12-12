# Setlist activity broadcast vs. its listener (2026-11-28)

## Objective

Resolve the reported finding in `src/data/repositories/setlists.js`: `subscribeActivity` and
`broadcastActivity` shared one Realtime topic, `setlist-activity:<id>`.

## What was actually wrong

`RealtimeClient.channel(topic)` **dedupes by topic** — it returns the existing channel
(`@supabase/realtime-js` 2.119.2, `RealtimeClient.js:338-350`). So the "one-shot sender channel"
documented in the module comment was the listener's own channel object, with two consequences:

- `RealtimeChannel.subscribe` on an already-open channel returns **without** invoking its callback
  (`RealtimeChannel.js:135-183`). So once the feed was subscribed, the sender's `send` never ran:
  neither the local prepend… except the caller does prepend, so the emitter appeared to work while
  **no peer ever received the event**.
- When the callback did run (the broadcast landed while the channel was still joining),
  `removeChannel(channel)` unsubscribed the listener itself — the feed stopped for good, silently.

The two symptoms are one defect: the sender did not own the channel it was tearing down.

## Decision and fix

One channel per topic, recorded in a module-level `Map` when the feed subscribes.
`broadcastActivity` sends on the channel the feed already listens on and never removes it. Only
when nothing is listening does it open a one-shot channel — safe then, because no other caller
holds that topic. A separate sender topic is not an option: Realtime delivers a broadcast to its
own topic, so the emitter and the feed must share one.

Sending before the channel has joined stays safe: broadcast `send` falls back to the REST endpoint
rather than dropping the message.

## Verification

| Check | Result |
|---|---|
| `pnpm exec vitest run src/data/repositories/setlists.test.js` | 3 passed |
| same test against the pre-fix `setlists.js` (stashed) | **fails** — `send` called 0 times |
| `pnpm test` | 49 files / 620 tests passed |
| `pnpm typecheck` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | exit 0 (>500 kB chunk warning pre-existing) |
| `bash scripts/check-test-integrity.sh` | OK, 54 files scanned |
| `bash scripts/check-doc-counts.sh` | OK — 48 migrations, 26 smokes, 49 features, 789 scenarios |

The regression test's fake reproduces the library's dedupe and its no-op second `subscribe`; with a
per-call channel object the pre-fix code would pass, which is why the fake has to be faithful.
