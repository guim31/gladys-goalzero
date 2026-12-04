// -----------------------------------------------------------------------------
// Quiet logs: nothing at info level for a normal refresh, one line at the
// first failure and one at the recovery.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from './helpers/world.js';

const visible = (logger) => logger.lines.filter((line) => line.level !== 'debug');

test('a normal refresh cycle writes nothing at info level', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    world.logger.clear();
    for (let i = 0; i < 6; i += 1) {
      world.yeti.state.wattsOut = 40 + i;
      world.tick();
      await world.app.cycle();
    }
    assert.deepEqual(visible(world.logger), []);
    assert.ok(world.logger.at('debug').length > 0, 'the details stay available in debug');
  } finally {
    await world.close();
  }
});

test('the startup says it once: the Yeti found, how many answered', async () => {
  const world = await createWorld();
  try {
    assert.deepEqual(
      world.logger.at('info').map((line) => line.text.replace(/127\.0\.0\.1:\d+/, 'HOST')),
      ['Found Goal Zero Yeti 1400 at HOST', '1 of 1 Yeti(s) answered'],
    );
  } finally {
    await world.close();
  }
});

test('a Yeti off the Wi-Fi: one warning, silence while it lasts, one line at the recovery', async () => {
  const world = await createWorld({ addDevices: true });
  try {
    world.logger.clear();
    world.yeti.failure = 'refuse';
    for (let i = 0; i < 5; i += 1) {
      world.tick();
      await world.app.cycle();
    }
    assert.equal(world.logger.at('warn').length, 1);
    assert.match(world.logger.at('warn')[0].text, /does not answer/);
    assert.equal(world.logger.at('error').length, 0);
    const statuses = world.gladys.fake.connectionStatuses;
    assert.equal(statuses.at(-1).connected, false);
    assert.match(statuses.at(-1).message.fr, /Aucun Yeti ne répond/);
    assert.equal(statuses.filter((status) => status.connected === false).length, 1, 'said once');

    world.yeti.failure = null;
    world.tick();
    await world.app.cycle();
    assert.equal(world.logger.at('info').length, 1);
    assert.match(world.logger.at('info')[0].text, /answers again/);
    assert.equal(world.gladys.fake.connectionStatus.connected, true);
  } finally {
    await world.close();
  }
});
