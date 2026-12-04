// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, fake Yetis on 127.0.0.1, a
// recording logger, a hand-driven clock, and the integration wired on top.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../../src/app.js';
import { startFakeYeti } from './fakeYeti.js';

/** A logger that keeps every line, for the tests on the logs. */
export function createRecordingLogger() {
  const lines = [];
  const write =
    (level) =>
    (...args) =>
      lines.push({
        level,
        text: args.map((arg) => (arg instanceof Error ? arg.stack : String(arg))).join(' '),
      });
  const logger = {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
  };
  logger.lines = lines;
  logger.at = (level) => lines.filter((line) => line.level === level);
  logger.clear = () => lines.splice(0, lines.length);
  return logger;
}

/**
 * @param {object} [options]
 * @param {string[]} [options.models] one fake Yeti per model
 * @param {string[]} [options.extraHosts] more addresses in the configuration
 * @param {object} [options.config] merged into the configuration
 * @param {boolean} [options.connect]
 * @param {boolean} [options.addDevices] create every discovered device in Gladys
 * @param {boolean} [options.timers]
 */
export async function createWorld({
  models = ['1400'],
  extraHosts = [],
  config = {},
  connect = true,
  addDevices = false,
  timers = false,
} = {}) {
  const yetis = [];
  for (const model of models) {
    yetis.push(await startFakeYeti({ model }));
  }
  const clock = { now: Date.UTC(2026, 9, 14, 10, 0, 0) };
  const gladys = createFakeGladys({
    config: {
      hosts: [...yetis.map((yeti) => yeti.host), ...extraHosts].join(', '),
      language: 'fr',
      ...config,
    },
  });
  const logger = createRecordingLogger();
  const app = createApp(gladys, { timers, logger, now: () => clock.now });
  const world = {
    gladys,
    yetis,
    yeti: yetis[0],
    app,
    logger,
    clock,
    /** Move the clock forward, by default one refresh period. */
    tick(ms = 30_000) {
      clock.now += ms;
    },
    async close() {
      app.stop();
      await Promise.all(yetis.map((yeti) => yeti.close()));
    },
  };
  if (connect) {
    await gladys.connect();
  }
  if (addDevices) {
    await addAll(world);
  }
  return world;
}

/** Add every discovered device to Gladys, as the user would. */
export async function addAll(world) {
  for (const device of world.gladys.fake.discoveredDevices) {
    await world.gladys.fake.deviceCreated(device);
  }
}

/** The external id of a feature of the device of a fake Yeti. */
export function featureId(world, key, yeti = world.yeti) {
  return world.gladys.externalIds('yeti', yeti.sysinfo.macAddress).feature(key);
}

/** The device external id of a fake Yeti. */
export function deviceId(world, yeti = world.yeti) {
  return world.gladys.externalIds('yeti', yeti.sysinfo.macAddress).device;
}
