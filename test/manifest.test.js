// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ACTION, LOW_THRESHOLDS, SCENE_ACTION, TRIGGER } from '../src/app.js';
import { DEFAULT_CONFIG, LANGUAGES, normalizeConfig } from '../src/config.js';
import { PORTS } from '../src/yeti/model.js';
import { WIDGET_KEY } from '../src/widgets.js';
import { createWorld } from './helpers/world.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

// Every list of form fields the manifest can declare (same field grammar).
const allFields = [
  ...(manifest.config_schema ?? []),
  ...[
    ...(manifest.actions ?? []),
    ...(manifest.scene_triggers ?? []),
    ...(manifest.scene_actions ?? []),
  ].flatMap((item) => item.fields ?? []),
  ...(manifest.widgets ?? []).flatMap((widget) => widget.settings ?? []),
];

// The handlers the integration registers on the SDK.
const world = await createWorld({ connect: false, models: [] });
const handlerKeys = (prefix) =>
  Object.keys(world.gladys.handlers)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length))
    .sort();
await world.close();

const keysOf = (list) => (list ?? []).map((entry) => entry.key).sort();

test('identity: name, image, local transport, energy category', () => {
  assert.equal(manifest.name, 'Goal Zero Yeti');
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.docker_image, `ghcr.io/guim31/gladys-goalzero:${pkg.version}`);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-goalzero/main/cover.png',
  );
  assert.deepEqual(manifest.transports, ['local']);
  assert.deepEqual(manifest.categories, ['energy']);
  assert.match(manifest.gladys_version, />=\s*5\.1\.0/, 'widgets and scenes need 5.1.0');
});

test('version matches package.json', () => {
  assert.equal(manifest.version, pkg.version);
});

test('every manifest action has a handler, and vice versa', () => {
  assert.deepEqual(handlerKeys('action:'), keysOf(manifest.actions));
  assert.deepEqual(keysOf(manifest.actions), Object.values(ACTION).sort());
});

test('every scene action has a handler, and vice versa', () => {
  assert.deepEqual(handlerKeys('sceneAction:'), keysOf(manifest.scene_actions));
  assert.deepEqual(keysOf(manifest.scene_actions), Object.values(SCENE_ACTION).sort());
});

test('the port fields of the scene action are the ports of the code, none required', () => {
  const action = manifest.scene_actions.find((entry) => entry.key === SCENE_ACTION.SET_PORTS);
  const ports = action.fields.filter((field) => field.key !== 'device');
  assert.deepEqual(
    ports.map((field) => field.key),
    PORTS.map((port) => port.key),
  );
  for (const field of ports) {
    // An action applies no default and requires the required fields (#3155).
    assert.notEqual(field.required, true, field.key);
    assert.deepEqual(
      field.options.map((option) => option.value),
      ['on', 'off'],
    );
  }
});

test('every scene trigger fired by the code is declared, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.scene_triggers), Object.values(TRIGGER).sort());
  const low = manifest.scene_triggers.find((entry) => entry.key === TRIGGER.BATTERY_LOW);
  assert.deepEqual(
    low.fields.find((field) => field.key === 'threshold').options.map((option) => option.value),
    LOW_THRESHOLDS.map(String),
  );
});

test('every widget has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);
  assert.deepEqual(handlerKeys('widget:'), [WIDGET_KEY]);
});

test('the config defaults are the code defaults, control off by default', () => {
  const fields = Object.fromEntries(
    manifest.config_schema.filter((field) => field.type !== 'section').map((f) => [f.key, f]),
  );
  assert.deepEqual(Object.keys(fields).sort(), Object.keys(DEFAULT_CONFIG).sort());
  const defaults = Object.fromEntries(
    Object.entries(fields)
      .filter(([, field]) => field.default !== undefined)
      .map(([key, field]) => [key, field.default]),
  );
  assert.deepEqual(normalizeConfig(defaults), DEFAULT_CONFIG);
  assert.equal(fields.allow_control.default, false);
  assert.deepEqual(
    fields.language.options.map((option) => option.value),
    LANGUAGES,
  );
});

test('no secret field in an action, nor in a scene card (unfillable or readable)', () => {
  for (const item of [
    ...(manifest.actions ?? []),
    ...(manifest.scene_triggers ?? []),
    ...(manifest.scene_actions ?? []),
  ]) {
    for (const field of item.fields ?? []) {
      assert.notEqual(field.type, 'secret', `${item.key}.${field.key}`);
    }
  }
});

test('number fields: integer min and default (the form has no step)', () => {
  for (const field of allFields.filter((f) => f.type === 'number')) {
    assert.ok(Number.isInteger(field.min ?? 0), field.key);
    assert.ok(field.default === undefined || Number.isInteger(field.default), field.key);
  }
});

test('select defaults are among the options', () => {
  for (const field of allFields.filter((f) => f.type === 'select' && f.default !== undefined)) {
    assert.ok(
      field.options.some((option) => option.value === field.default),
      `${field.key}: ${field.default}`,
    );
  }
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [language, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `${language}: ${text.length}`);
  }
});
