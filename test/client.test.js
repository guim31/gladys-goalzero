// -----------------------------------------------------------------------------
// The HTTP client and the parsing of the answers, against the fake Yeti.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYetiClient, isValidHost, YetiError } from '../src/yeti/client.js';
import { normalizeMac, parseIdentity, parseState } from '../src/yeti/model.js';
import { parseHosts } from '../src/config.js';
import { MODELS, deadHost, startFakeYeti } from './helpers/fakeYeti.js';

test('reads /sysinfo and /state, switches ports with POST /state', async () => {
  const yeti = await startFakeYeti();
  try {
    const client = createYetiClient(yeti.host);
    assert.equal((await client.sysinfo()).model, 'Yeti 1400');
    assert.equal((await client.state()).socPercent, 95);
    const answered = await client.setState({ acPortStatus: 0 });
    assert.equal(answered.acPortStatus, 0);
    assert.deepEqual(yeti.requests, [
      'GET /sysinfo',
      'GET /state',
      'POST /state {"acPortStatus":0}',
    ]);
  } finally {
    await yeti.close();
  }
});

test('one request at a time per Yeti', async () => {
  const yeti = await startFakeYeti();
  try {
    const client = createYetiClient(yeti.host);
    const results = await Promise.all([client.state(), client.sysinfo(), client.state()]);
    assert.equal(results.length, 3);
    assert.deepEqual(yeti.requests, ['GET /state', 'GET /sysinfo', 'GET /state']);
  } finally {
    await yeti.close();
  }
});

test('errors: nothing answers, not JSON, not a Yeti', async () => {
  const dead = createYetiClient(await deadHost());
  await assert.rejects(dead.state(), (err) => err instanceof YetiError && err.kind === 'network');
  const yeti = await startFakeYeti();
  try {
    const client = createYetiClient(yeti.host);
    yeti.failure = 'garbage';
    await assert.rejects(client.state(), (err) => err.kind === 'invalid');
    yeti.failure = 'other';
    await assert.rejects(client.state(), /not a Goal Zero Yeti state/);
    await assert.rejects(client.sysinfo(), /not a Goal Zero Yeti/);
    yeti.failure = 'empty-post';
    assert.equal(await client.setState({ usbPortStatus: 1 }), undefined);
  } finally {
    await yeti.close();
  }
});

test('a timeout is a network error', async () => {
  // AbortSignal.timeout does not keep Node 22 alive: a timer does.
  const keepAlive = setTimeout(() => {}, 5_000);
  const client = createYetiClient('192.0.2.1', {
    timeoutMs: 10,
    fetch: (url, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      ),
  });
  await assert.rejects(
    client.state(),
    (err) => err.kind === 'network' && /no answer/.test(err.message),
  );
  clearTimeout(keepAlive);
});

test('the parsing of the real answers', () => {
  const s1400 = parseState(MODELS[1400].state);
  assert.equal(s1400.batteryLevel, 95);
  assert.equal(s1400.minutesRemaining, undefined, '-1 is unknown');
  assert.equal(s1400.hasTimeRemaining, true);
  assert.deepEqual(s1400.ports, { usb_port: 0, v12_port: 0, ac_port: 1 });
  const s3000 = parseState(MODELS[3000].state);
  assert.equal(s3000.inputDetected, undefined);
  assert.equal(s3000.minutesRemaining, 681);
  assert.equal(parseState({ ...MODELS[1400].state, socPercent: 101 }).batteryLevel, 100);
  assert.deepEqual(parseIdentity(MODELS[3000].sysinfo), {
    id: '6a7b8c9d0e1f',
    mac: '6a7b8c9d0e1f',
    thingName: 'yeti6a7b8c9d0e1f',
    model: 'Yeti 3000',
    firmware: '0.7.2',
  });
  assert.equal(normalizeMac('0A:1B:2C:3D:4E:5F'), '0a1b2c3d4e5f');
  assert.equal(parseIdentity({ name: 'Yeti-ABC', model: 'Yeti 1500X' }).id, 'yetiabc');
});

test('the addresses of the configuration', () => {
  assert.deepEqual(parseHosts(' 192.0.2.10, http://yeti.lan/ ;192.0.2.10 192.0.2.11:8080'), {
    valid: ['192.0.2.10', 'yeti.lan', '192.0.2.11:8080'],
    invalid: [],
  });
  assert.deepEqual(parseHosts('192.0.2.10/state, a@b').invalid, ['192.0.2.10/state', 'a@b']);
  assert.equal(isValidHost('-bad'), false);
  assert.throws(() => createYetiClient('a b'), YetiError);
});
