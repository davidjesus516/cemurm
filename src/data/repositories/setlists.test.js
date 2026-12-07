import { beforeEach, describe, expect, it, vi } from 'vitest'

import { supabase } from '../supabase.js'
import { broadcastActivity, subscribeActivity } from './setlists.js'

// Setlist activity feed (R11) — the half that is easy to get wrong is the channel.
// `RealtimeClient.channel(topic)` DEDUPES by topic: it returns the existing channel.
// So a one-shot sender channel opened on `setlist-activity:<id>` IS the listener's
// channel, and removing it after the send unsubscribes the feed — silently, after the
// local user's first action. The fake below reproduces exactly that dedupe, which is
// the point of the test: with a per-call channel object the old code would pass.

const h = vi.hoisted(() => ({ channels: new Map() }))

vi.mock('../supabase.js', () => {
  function makeChannel(topic) {
    const channel = {
      topic,
      handlers: [],
      on(_type, _filter, cb) {
        channel.handlers.push(cb)
        return channel
      },
      // RealtimeChannel.subscribe is a no-op once the channel is open: it returns
      // itself WITHOUT invoking the callback. That is why a sender that reuses the
      // listener's channel never sees `SUBSCRIBED` a second time.
      subscribe(cb) {
        if (channel.subscribed) return channel
        channel.subscribed = true
        cb?.('SUBSCRIBED')
        return channel
      },
      send: vi.fn(async () => 'ok'),
      deliver(payload) {
        for (const handler of channel.handlers) handler({ payload })
      },
    }
    return channel
  }

  /** RealtimeClient.channel: one channel per topic, reused on every call. */
  function channel(topic) {
    if (!h.channels.has(topic)) h.channels.set(topic, makeChannel(topic))
    return h.channels.get(topic)
  }

  const removed = []
  function removeChannel(chan) {
    removed.push(chan.topic)
    h.channels.delete(chan.topic)
    return Promise.resolve('ok')
  }

  return { supabase: { channel, removeChannel, __removed: removed } }
})

// setlists.js imports the offline layer at module scope; none of it is touched here
// and the real modules need IndexedDB.
vi.mock('../../offline/cache.js', () => ({
  offlineGet: vi.fn(async () => null),
  offlineSet: vi.fn(async () => {}),
  offlineRemove: vi.fn(async () => {}),
}))
vi.mock('../../offline/queue.js', () => ({
  enqueueOp: vi.fn(async () => {}),
  newOpKey: vi.fn(() => 'op'),
}))

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  h.channels.clear()
  supabase.__removed.length = 0
})

describe('broadcastActivity shares its topic with the feed listener', () => {
  it('sends on the listening channel and leaves the subscription alive', async () => {
    const received = []
    subscribeActivity('s1', (payload) => received.push(payload))

    const payload = broadcastActivity('s1', 'reorder', 'Ana')
    await settle()

    expect(payload).toEqual({ action: 'reorder', actor: 'Ana', ts: expect.any(Number) })
    const channel = h.channels.get('setlist-activity:s1')
    expect(channel).toBeDefined()
    expect(channel.subscribed).toBe(true)
    expect(channel.send).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'setlist-activity',
      payload,
    })
    expect(supabase.__removed).toEqual([])

    // The subscription still receives peer events after the local emitter ran.
    channel.deliver({ action: 'added', actor: 'Lucia', ts: 1 })
    expect(received).toEqual([{ action: 'added', actor: 'Lucia', ts: 1 }])
  })

  it('uses a one-shot channel and removes it when nothing listens', async () => {
    const payload = broadcastActivity('s2', 'added', 'Ana')
    await settle()

    expect(h.channels.get('setlist-activity:s2')).toBeUndefined()
    expect(supabase.__removed).toEqual(['setlist-activity:s2'])
    expect(payload.action).toBe('added')
  })

  it('removes the channel on unsubscribe', () => {
    const off = subscribeActivity('s3', () => {})
    off()

    expect(supabase.__removed).toEqual(['setlist-activity:s3'])
    expect(h.channels.has('setlist-activity:s3')).toBe(false)
  })
})
