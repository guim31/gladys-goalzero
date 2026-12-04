// -----------------------------------------------------------------------------
// Scene triggers: battery under a threshold (once per discharge, re-armed 5
// points above), charge complete (once per charge, re-armed under 95 %).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, deviceId } from './helpers/world.js';

async function readAt(world, soc, extra = {}) {
  Object.assign(world.yeti.state, { socPercent: soc, ...extra });
  world.tick();
  await world.app.cycle();
}

const events = (world, key) => world.gladys.fake.sceneEvents.filter((e) => e.key === key);

test('battery low: once per threshold crossed, re-armed 5 points above it', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    await readAt(world, 22);
    assert.deepEqual(
      events(world, 'battery_low').map((e) => e.data.threshold),
      [50, 40, 30, 25],
      'from 95 % to 22 %: the thresholds crossed, the biggest first',
    );
    await readAt(world, 20);
    await readAt(world, 19);
    await readAt(world, 21);
    await readAt(world, 18);
    const low = events(world, 'battery_low');
    assert.deepEqual(
      low.map((e) => e.data.threshold),
      [50, 40, 30, 25, 20],
      '20 % fires once, despite the bounce',
    );
    assert.deepEqual(low.at(-1).data, {
      device: deviceId(world),
      threshold: 20,
      device_name: 'Goal Zero Yeti 1400',
      battery_level: 20,
    });
    await readAt(world, 26);
    await readAt(world, 19);
    assert.equal(events(world, 'battery_low').at(-1).data.threshold, 20, 'fires again');
    assert.equal(events(world, 'battery_low').length, 6);
  } finally {
    await world.close();
  }
});

test('battery low: a restart with a low battery does not fire', async () => {
  const world = await createWorld({ connect: false });
  try {
    world.yeti.state.socPercent = 8;
    await world.gladys.connect();
    world.tick();
    await world.app.cycle();
    assert.deepEqual(world.gladys.fake.sceneEvents, []);
  } finally {
    await world.close();
  }
});

test('charge complete: once at 100 %, again only after going under 95 %', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    await readAt(world, 97, { isCharging: 1 });
    await readAt(world, 101, { isCharging: 0 });
    await readAt(world, 100);
    const done = events(world, 'charge_complete');
    assert.equal(done.length, 1);
    assert.deepEqual(done[0].data, {
      device: deviceId(world),
      device_name: 'Goal Zero Yeti 1400',
      battery_level: 100,
      energy_stored: 1330,
    });
    await readAt(world, 96);
    await readAt(world, 100);
    assert.equal(events(world, 'charge_complete').length, 1, 'not under 95 %: not re-armed');
    await readAt(world, 90);
    await readAt(world, 100);
    assert.equal(events(world, 'charge_complete').length, 2);
  } finally {
    await world.close();
  }
});

test('charge complete: the charge stops at 99 % with the input still there', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    await readAt(world, 98, { isCharging: 1, inputDetected: 1 });
    await readAt(world, 99, { isCharging: 0, inputDetected: 1 });
    assert.equal(events(world, 'charge_complete').length, 1);
  } finally {
    await world.close();
  }
});
