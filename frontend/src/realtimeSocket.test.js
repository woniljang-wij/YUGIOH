import test from 'node:test';
import assert from 'node:assert/strict';

import { buildRealtimeWsUrl, createRealtimeSocket } from './realtimeSocket.js';

test('buildRealtimeWsUrl maps http/https origins and query parameters cleanly', () => {
  assert.equal(
    buildRealtimeWsUrl(
      { channel: 'duel', match_id: 'm-123', since_version: 4, empty: '' },
      { protocol: 'http:', host: '127.0.0.1:5000' }
    ),
    'ws://127.0.0.1:5000/ws?channel=duel&match_id=m-123&since_version=4'
  );
  assert.equal(
    buildRealtimeWsUrl(
      { code: '654321' },
      { protocol: 'https:', host: 'yugioh.example.com' }
    ),
    'wss://yugioh.example.com/ws?code=654321'
  );
});

test('createRealtimeSocket auto-replies to server ping, forwards payloads, and closes cleanly', () => {
  const originalWindow = globalThis.window;
  globalThis.window = { location: { protocol: 'http:', host: '127.0.0.1:5000' } };
  const instances = [];
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      this.closed = false;
      instances.push(this);
    }
    send(raw) {
      this.sent.push(JSON.parse(raw));
    }
    close() {
      this.closed = true;
      this.readyState = 3;
      this.onclose?.({ code: 1000 });
    }
  }

  const received = [];
  let opened = 0;
  try {
    const client = createRealtimeSocket({
      params: { code: '112233' },
      WebSocketImpl: FakeWebSocket,
      pingIntervalMs: 0,
      onOpen: () => { opened += 1; },
      onMessage: (msg) => received.push(msg)
    });

    assert.equal(instances.length, 1);
    assert.equal(instances[0].url, 'ws://127.0.0.1:5000/ws?code=112233');

    instances[0].readyState = 1;
    instances[0].onopen?.({});
    assert.equal(opened, 1);
    assert.equal(client.isOpen(), true);

    instances[0].onmessage?.({ data: JSON.stringify({ type: 'ping' }) });
    assert.deepEqual(instances[0].sent, [{ type: 'pong' }]);

    instances[0].onmessage?.({ data: JSON.stringify({ type: 'room_update', room: { version: 2 } }) });
    assert.deepEqual(received, [{ type: 'room_update', room: { version: 2 } }]);

    client.close();
    assert.equal(instances[0].closed, true);
    assert.equal(client.isOpen(), false);
  } finally {
    globalThis.window = originalWindow;
  }
});
