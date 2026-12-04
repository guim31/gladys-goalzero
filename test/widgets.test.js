// -----------------------------------------------------------------------------
// The "Goal Zero Yeti" widget: within the core budget, localized, port
// buttons bound to existing features and only when allowed.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { formatDuration } from '../src/widgets.js';
import { createWorld, deviceId, featureId } from './helpers/world.js';

const widget = async (world, settings = {}, language = 'fr') => {
  const ack = await world.gladys.fake.widgetGet('yeti', { settings, language });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(validateWidgetContent(ack.data.content), [], 'rendered exactly as sent');
  return ack.data.content;
};

test('battery gauge, powers, details; no button while port control is off', async () => {
  const world = await createWorld({ models: ['3000'], addDevices: true });
  try {
    const content = await widget(world, { device: deviceId(world) });
    assert.deepEqual(
      content.components.map((c) => c.type),
      ['gauge', 'value', 'value', 'status'],
    );
    assert.equal(content.components[0].value, 69);
    assert.deepEqual(
      content.components[3].items.map((item) => [item.label, item.value]),
      [
        ['État', 'En charge'],
        ['Plein dans', '11 h 21'],
        ['Énergie restante', '2,070 Wh'],
        ['Température', '30 °C'],
      ],
    );
  } finally {
    await world.close();
  }
});

test('port buttons: bound to the features of the device, state told by the icon', async () => {
  const world = await createWorld({ addDevices: true, config: { allow_control: true } });
  try {
    const content = await widget(world, { device: deviceId(world) }, 'de');
    const buttons = content.components.filter((c) => c.type === 'button');
    assert.deepEqual(
      buttons.map((b) => [b.label, b.icon, b.device_feature, b.value]),
      [
        ['USB', 'circle', featureId(world, 'usb_port'), 1],
        ['12 V', 'circle', featureId(world, 'v12_port'), 1],
        ['AC', 'check-circle', featureId(world, 'ac_port'), 0],
      ],
    );
    assert.ok(content.components.length <= 8);
    const features = world.gladys.fake.devices[0].features.map((f) => f.external_id);
    for (const button of buttons) {
      assert.ok(features.includes(button.device_feature), button.device_feature);
    }

    const hidden = await widget(world, {
      device: deviceId(world),
      show_ports: false,
      show_details: false,
    });
    assert.deepEqual(
      hidden.components.map((c) => c.type),
      ['gauge', 'value', 'value'],
    );
  } finally {
    await world.close();
  }
});

test('no button for a Yeti not added to Gladys; "not answering" when it is off', async () => {
  const world = await createWorld({ config: { allow_control: true } });
  try {
    let content = await widget(world, {}, 'en');
    assert.equal(content.components.filter((c) => c.type === 'button').length, 0);
    world.yeti.failure = 'refuse';
    world.tick();
    content = await widget(world, {}, 'en');
    const status = content.components.find((c) => c.type === 'status');
    assert.equal(status.items[0].value, 'Not answering');
  } finally {
    await world.close();
  }
});

test('not configured: one sentence', async () => {
  const world = await createWorld({ models: [] });
  try {
    const content = await widget(world, {}, 'es');
    assert.match(content.components[0].text, /Introduzca la dirección/);
  } finally {
    await world.close();
  }
});

test('durations stay short', () => {
  assert.equal(formatDuration(5), '5 min');
  assert.equal(formatDuration(60), '1 h');
  assert.equal(formatDuration(95), '1 h 35');
  assert.equal(formatDuration(3000), '2 d 2 h');
});
