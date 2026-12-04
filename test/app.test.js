// -----------------------------------------------------------------------------
// The integration against fake Yetis (real HTTP on 127.0.0.1) and the SDK's
// fake Gladys: discovery, states, the container's own refresh timer, the
// port commands, the manifest action and the scene action.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createWorld, deviceId, featureId } from './helpers/world.js';
import { deadHost } from './helpers/fakeYeti.js';

const stateRequests = (yeti) => yeti.requests.filter((r) => r === 'GET /state').length;

test('one device per Yeti, identified by its MAC address, with the fields it reports', async () => {
  const world = await createWorld({ models: ['1400', '3000'] });
  try {
    const [y1400, y3000] = world.gladys.fake.discoveredDevices;
    assert.equal(y1400.external_id, deviceId(world, world.yetis[0]));
    assert.equal(y1400.name, 'Goal Zero Yeti 1400');
    assert.equal(y1400.model, 'Yeti 1400');
    assert.deepEqual(y1400.params, [{ name: 'YETI_HOST', value: world.yetis[0].host }]);
    assert.equal(y1400.should_poll, true);
    assert.equal(y1400.poll_frequency, 30_000);
    const keys = (device) => device.features.map((f) => f.external_id.split(':').at(-1));
    assert.deepEqual(keys(y1400), [
      'battery_level',
      'energy_stored',
      'input_power',
      'output_power',
      'time_remaining',
      'temperature',
      'charging',
      'input_detected',
      'usb_port',
      'v12_port',
      'ac_port',
    ]);
    // Firmware 0.7.2 sends no inputDetected: no feature for it.
    assert.ok(!keys(y3000).includes('input_detected'));
    assert.equal(y3000.features.length, 10);
    const ac = y1400.features.find((f) => f.external_id.endsWith(':ac_port'));
    assert.equal(ac.name, 'Prises AC');
    assert.equal(ac.read_only, false);
    assert.equal(ac.has_feedback, true);
    assert.equal(world.gladys.fake.connectionStatus.connected, true);
  } finally {
    await world.close();
  }
});

test('the states of an added Yeti, republished at its creation', async () => {
  const world = await createWorld({ models: ['1400', '3000'], addDevices: true });
  try {
    const last = (key, yeti) => world.gladys.fake.lastState(featureId(world, key, yeti));
    const [y1400, y3000] = world.yetis;
    assert.equal(last('battery_level', y1400), 95);
    assert.equal(last('energy_stored', y1400), 1330);
    assert.equal(last('output_power', y1400), 50.5);
    assert.equal(last('input_power', y1400), 0);
    assert.equal(last('temperature', y1400), 25);
    assert.equal(last('charging', y1400), 0);
    assert.equal(last('ac_port', y1400), 1);
    assert.equal(last('usb_port', y1400), 0);
    // -1: unknown while nothing flows, never published as a duration.
    assert.equal(last('time_remaining', y1400), undefined);
    assert.equal(last('time_remaining', y3000), 681);
    assert.equal(last('charging', y3000), 1);
    assert.ok(world.gladys.fake.widgetRefreshes.length > 0, 'the widget is refreshed');
  } finally {
    await world.close();
  }
});

test('the container reads the added Yetis on its own timer, without onPoll', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const world = await createWorld({ addDevices: true, timers: true });
  try {
    world.yeti.state.socPercent = 80;
    const before = stateRequests(world.yeti);
    world.tick();
    t.mock.timers.tick(30_000);
    for (let i = 0; i < 50 && stateRequests(world.yeti) === before; i += 1) {
      await new Promise((resolve) => globalThis.setImmediate(resolve));
    }
    for (
      let i = 0;
      i < 50 && world.gladys.fake.lastState(featureId(world, 'battery_level')) !== 80;
      i += 1
    ) {
      await nextTurn();
    }
    assert.equal(world.gladys.fake.lastState(featureId(world, 'battery_level')), 80);
    assert.ok(!world.gladys.fake.requests.some((r) => r.path.includes('poll')));
  } finally {
    await world.close();
  }
});

test('a Yeti not added to Gladys is not read again; onPoll skips a fresh read', async () => {
  const world = await createWorld();
  try {
    const before = stateRequests(world.yeti);
    world.tick();
    await world.app.cycle();
    assert.equal(stateRequests(world.yeti), before, 'not added: not read');

    const [device] = world.gladys.fake.discoveredDevices;
    await world.gladys.fake.deviceCreated(device);
    const afterCreate = stateRequests(world.yeti);
    world.tick(5_000);
    assert.deepEqual(await world.gladys.fake.poll(device), { success: true });
    assert.equal(stateRequests(world.yeti), afterCreate, 'read 5 s ago: skipped');
    world.tick(30_000);
    await world.gladys.fake.poll(device);
    assert.equal(stateRequests(world.yeti), afterCreate + 1);
  } finally {
    await world.close();
  }
});

test('a port command is refused while "Allow port control" is off', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    const device = world.gladys.fake.devices[0];
    const feature = device.features.find((f) => f.external_id.endsWith(':usb_port'));
    const ack = await world.gladys.fake.setValue(device, feature, 1);
    assert.equal(ack.success, false);
    assert.match(String(ack.error), /pilotage des ports est désactivé/);
    assert.ok(!world.yeti.requests.some((r) => r.startsWith('POST')));
    assert.equal(world.gladys.fake.lastState(feature.external_id), 0, 'real state put back');
  } finally {
    await world.close();
  }
});

test('a port command switches the port and publishes the state the Yeti answers', async () => {
  const world = await createWorld({ addDevices: true, config: { allow_control: true } });
  try {
    const device = world.gladys.fake.devices[0];
    const feature = device.features.find((f) => f.external_id.endsWith(':usb_port'));
    const ack = await world.gladys.fake.setValue(device, feature, 1);
    assert.equal(ack.success, true, ack.error);
    assert.ok(world.yeti.requests.includes('POST /state {"usbPortStatus":1}'));
    assert.equal(world.yeti.state.usbPortStatus, 1);
    assert.equal(world.gladys.fake.lastState(feature.external_id), 1);

    // A Yeti that answers the POST without a body: the state is read again.
    world.yeti.failure = 'empty-post';
    const ac = device.features.find((f) => f.external_id.endsWith(':ac_port'));
    assert.equal((await world.gladys.fake.setValue(device, ac, 0)).success, true);
    assert.equal(world.gladys.fake.lastState(ac.external_id), 0);

    // A Yeti that does not answer: the command fails, said in French.
    world.yeti.failure = 'refuse';
    const failed = await world.gladys.fake.setValue(device, feature, 0);
    assert.equal(failed.success, false);
    assert.match(String(failed.error), /n'a pas appliqué la commande/);
  } finally {
    await world.close();
  }
});

test('scene action: several ports in one command; failures are errors in four languages', async () => {
  const world = await createWorld({ addDevices: true, config: { allow_control: true } });
  try {
    const device = deviceId(world);
    const ok = await world.gladys.fake.sceneAction('set_ports', {
      device,
      usb_port: 'on',
      v12_port: 'on',
      ac_port: 'off',
    });
    assert.equal(ok.success, true, JSON.stringify(ok.error));
    assert.ok(
      world.yeti.requests.includes(
        'POST /state {"usbPortStatus":1,"v12PortStatus":1,"acPortStatus":0}',
      ),
    );
    assert.equal(world.gladys.fake.lastState(featureId(world, 'ac_port')), 0);

    const none = await world.gladys.fake.sceneAction('set_ports', { device, usb_port: null });
    assert.equal(none.success, false);
    assert.match(none.error.fr, /au moins un port/);

    const unknown = await world.gladys.fake.sceneAction('set_ports', {
      device: 'goalzero:yeti:000000000000',
      usb_port: 'on',
    });
    assert.equal(unknown.success, false);
    assert.match(unknown.error.fr, /inconnu/);

    await world.gladys.fake.configUpdated({ ...world.gladys.fake.config, allow_control: false });
    const off = await world.gladys.fake.sceneAction('set_ports', { device, usb_port: 'off' });
    assert.equal(off.success, false);
    assert.match(off.error.de, /Portsteuerung erlauben/);
  } finally {
    await world.close();
  }
});

test('test the connection: green with the Yetis found, red when none answers', async () => {
  const world = await createWorld({ models: ['3000'] });
  try {
    const ok = await world.gladys.fake.action('test_connection');
    assert.equal(ok.success, true, JSON.stringify(ok.error));
    assert.match(ok.data.message.fr, /1 Yeti trouvé\(s\) : Yeti 3000/);

    const dead = await deadHost();
    await world.gladys.fake.configUpdated({ ...world.gladys.fake.config, hosts: dead });
    const failed = await world.gladys.fake.action('test_connection');
    assert.equal(failed.success, false);
    assert.match(failed.error.fr, /Aucun Yeti ne répond/);

    await world.gladys.fake.configUpdated({ ...world.gladys.fake.config, hosts: 'yeti/../x' });
    const invalid = await world.gladys.fake.action('test_connection');
    assert.equal(invalid.success, false);
    assert.match(invalid.error.en, /Invalid address: yeti\/\.\.\/x/);

    await world.gladys.fake.configUpdated({ ...world.gladys.fake.config, hosts: '' });
    const empty = await world.gladys.fake.action('test_connection');
    assert.equal(empty.success, false);
    assert.match(empty.error.es, /Introduzca la dirección/);
  } finally {
    await world.close();
  }
});

test('not configured: said in the connection status, nothing published', async () => {
  const world = await createWorld({ models: [] });
  try {
    assert.equal(world.gladys.fake.connectionStatus.connected, false);
    assert.match(world.gladys.fake.connectionStatus.message.fr, /Saisissez l'adresse/);
    assert.deepEqual(world.gladys.fake.discoveredDevices, []);
  } finally {
    await world.close();
  }
});

test('a Yeti found later (off at the start) shows up in Discovery at the next cycle', async () => {
  const world = await createWorld({ connect: false, config: { language: 'en' } });
  try {
    world.yeti.failure = 'refuse';
    await world.gladys.connect();
    assert.deepEqual(world.gladys.fake.discoveredDevices, []);
    assert.equal(world.gladys.fake.connectionStatus.connected, false);
    world.yeti.failure = null;
    world.tick();
    await world.app.cycle();
    assert.equal(world.gladys.fake.discoveredDevices.length, 1);
    assert.equal(world.gladys.fake.discoveredDevices[0].features[0].name, 'Battery level');
    assert.equal(world.gladys.fake.connectionStatus.connected, true);
  } finally {
    await world.close();
  }
});
