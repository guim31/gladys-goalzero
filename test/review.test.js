// -----------------------------------------------------------------------------
// Edge cases: a port the Yeti refuses, a command that waits too long, the
// timer and onPoll together, the same Yeti under two addresses, a widget on
// a Yeti that is gone, a failed command, an old firmware at full charge.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYetiClient } from '../src/yeti/client.js';
import { createWorld, deviceId, featureId } from './helpers/world.js';

const stateRequests = (yeti) => yeti.requests.filter((r) => r === 'GET /state').length;

test('a port the Yeti refuses is a failure, and its real state stays shown', async () => {
  const world = await createWorld({ addDevices: true, config: { allow_control: true } });
  try {
    world.yeti.stuck.add('acPortStatus');
    const ack = await world.gladys.fake.sceneAction('set_ports', {
      device: deviceId(world),
      usb_port: 'on',
      ac_port: 'off',
    });
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /n'a pas changé l'état de : AC/);
    assert.match(ack.error.de, /AC/);
    assert.equal(world.gladys.fake.lastState(featureId(world, 'ac_port')), 1);
    assert.equal(world.gladys.fake.lastState(featureId(world, 'usb_port')), 1);

    const device = world.gladys.fake.devices[0];
    const ac = device.features.find((f) => f.external_id.endsWith(':ac_port'));
    const set = await world.gladys.fake.setValue(device, ac, 0);
    assert.equal(set.success, false);
    assert.match(String(set.error), /batterie vide ou surcharge/);
  } finally {
    await world.close();
  }
});

test('a command queued past its deadline is dropped, never sent late', async () => {
  let release;
  const calls = [];
  const client = createYetiClient('192.0.2.10', {
    fetch: async (url, { method }) => {
      calls.push(method);
      if (method === 'GET') {
        await new Promise((resolve) => (release = resolve));
      }
      return new Response(JSON.stringify({ thingName: 'yeti', socPercent: 50 }));
    },
  });
  const read = client.state();
  const command = client.setState({ acPortStatus: 0 }, { deadlineMs: 20 });
  await new Promise((resolve) => setTimeout(resolve, 40));
  release();
  await read;
  await assert.rejects(command, /busy, command dropped/);
  assert.deepEqual(calls, ['GET'], 'the POST never left');
});

test('the timer skips a Yeti that onPoll has just read', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    const [device] = world.gladys.fake.devices;
    world.tick();
    await world.gladys.fake.poll(device);
    const afterPoll = stateRequests(world.yeti);
    world.tick(10_000);
    await world.app.cycle();
    assert.equal(stateRequests(world.yeti), afterPoll, 'read 10 s ago: skipped');
    world.tick(20_000);
    await world.app.cycle();
    assert.equal(stateRequests(world.yeti), afterPoll + 1);
  } finally {
    await world.close();
  }
});

test('the same Yeti under two addresses: one device, read once, one event', async () => {
  const world = await createWorld({ connect: false });
  try {
    const port = world.yeti.host.split(':')[1];
    world.gladys.fake.config.hosts = `${world.yeti.host}, localhost:${port}`;
    await world.gladys.connect();
    assert.equal(world.gladys.fake.discoveredDevices.length, 1);
    await world.gladys.fake.deviceCreated(world.gladys.fake.discoveredDevices[0]);
    world.yeti.state.socPercent = 45;
    world.tick();
    const before = stateRequests(world.yeti);
    await world.app.cycle();
    assert.equal(stateRequests(world.yeti), before + 1);
    assert.equal(world.gladys.fake.sceneEvents.length, 1, 'battery under 50 % said once');
    assert.equal(world.logger.at('warn').length, 1);
    assert.match(world.logger.at('warn')[0].text, /same Yeti/);
  } finally {
    await world.close();
  }
});

test('a widget on a Yeti that is gone shows no other Yeti', async () => {
  const world = await createWorld();
  try {
    const ack = await world.gladys.fake.widgetGet('yeti', {
      settings: { device: 'ext:test-integration:yeti:000000000000' },
      language: 'en',
    });
    assert.equal(ack.data.content.components.length, 1);
    assert.match(ack.data.content.components[0].text, /No answer from the Yeti yet/);
  } finally {
    await world.close();
  }
});

test('a command to a Yeti that stopped answering marks it offline at once', async () => {
  const world = await createWorld({ addDevices: true, config: { allow_control: true } });
  try {
    world.yeti.failure = 'refuse';
    const ack = await world.gladys.fake.sceneAction('set_ports', {
      device: deviceId(world),
      usb_port: 'on',
    });
    assert.equal(ack.success, false);
    assert.equal(world.gladys.fake.connectionStatus.connected, false);
    const widget = await world.gladys.fake.widgetGet('yeti', { language: 'en' });
    const status = widget.data.content.components.find((c) => c.type === 'status');
    assert.equal(status.items[0].value, 'Not answering');
  } finally {
    await world.close();
  }
});

test('charge complete on firmware 0.7 (no inputDetected): the input power tells', async () => {
  const world = await createWorld({ models: ['3000'], addDevices: true });
  try {
    Object.assign(world.yeti.state, { socPercent: 98, isCharging: 1 });
    world.tick();
    await world.app.cycle();
    Object.assign(world.yeti.state, { socPercent: 99, isCharging: 0, wattsIn: 12 });
    world.tick();
    await world.app.cycle();
    assert.equal(
      world.gladys.fake.sceneEvents.filter((e) => e.key === 'charge_complete').length,
      1,
    );
  } finally {
    await world.close();
  }
});

test('a device without MAC address nor name is not a usable Yeti', async () => {
  const world = await createWorld({ connect: false });
  try {
    world.yeti.sysinfo = { model: 'Yeti 1400', macAddress: 'unknown' };
    world.yeti.state.thingName = '';
    await world.gladys.connect();
    assert.deepEqual(world.gladys.fake.discoveredDevices, []);
    assert.match(world.logger.at('warn')[0].text, /no MAC address nor name/);
  } finally {
    await world.close();
  }
});
