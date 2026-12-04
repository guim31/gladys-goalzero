// -----------------------------------------------------------------------------
// PURE: a Yeti -> one Gladys device and its states. No I/O.
//
// The external id is built from the MAC address of the Yeti (/sysinfo), never
// from its address or its name, and the feature keys are English and stable:
// they are forever (see CLAUDE.md). A feature is only published when the Yeti
// reports its field: an older firmware without `inputDetected` gets no
// "Input detected" feature.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { featureName } from './i18n.js';
import { PORTS } from './yeti/model.js';

/** First part of the external ids. */
export const KIND = 'yeti';

/** Feature keys, last part of the feature external ids. */
export const FEATURE = {
  BATTERY_LEVEL: 'battery_level',
  ENERGY_STORED: 'energy_stored',
  INPUT_POWER: 'input_power',
  OUTPUT_POWER: 'output_power',
  TIME_REMAINING: 'time_remaining',
  TEMPERATURE: 'temperature',
  CHARGING: 'charging',
  INPUT_DETECTED: 'input_detected',
  USB_PORT: 'usb_port',
  V12_PORT: 'v12_port',
  AC_PORT: 'ac_port',
};

/** Device parameter holding the address the Yeti was read at. */
export const HOST_PARAM = 'YETI_HOST';

/** How often the Yeti is read, as Home Assistant does. */
export const POLL_MS = DEVICE_POLL_FREQUENCIES.EVERY_30_SECONDS;

// Display bounds (the core never enforces them): the Yeti 6000X stores 6 kWh,
// takes up to 1.2 kW (solar + AC) and its inverter gives 2 kW, 3.5 kW surge.
const MAX_ENERGY_WH = 10_000;
const MAX_POWER_W = 4000;
const MAX_MINUTES = 100_000;

/** @param {object} gladys @param {string} id platform id (MAC address) */
export const idsOf = (gladys, id) => gladys.externalIds(KIND, id);

function feature(ids, key, language, category, type, { unit, min = 0, max, control = false }) {
  return {
    name: featureName(key, language),
    external_id: ids.feature(key),
    category,
    type,
    ...(unit ? { unit } : {}),
    min,
    max,
    read_only: !control,
    has_feedback: control,
    keep_history: true,
  };
}

/**
 * The Gladys device of a Yeti.
 * @param {object} gladys
 * @param {{ identity: object, host: string, reading: object }} yeti
 * @param {string} language of the feature names
 */
export function buildDevice(gladys, yeti, language) {
  const { identity, reading } = yeti;
  const ids = idsOf(gladys, identity.id);
  const f = (key, ...rest) => feature(ids, key, language, ...rest);
  const features = [];
  if (reading.batteryLevel !== undefined) {
    features.push(
      f(FEATURE.BATTERY_LEVEL, CATEGORIES.BATTERY_STORAGE, TYPES.BATTERY_STORAGE.BATTERY_LEVEL, {
        unit: UNITS.PERCENT,
        max: 100,
      }),
    );
  }
  if (reading.energyWh !== undefined) {
    features.push(
      f(
        FEATURE.ENERGY_STORED,
        CATEGORIES.BATTERY_STORAGE,
        TYPES.BATTERY_STORAGE.BATTERY_ENERGY_REMAINING,
        { unit: UNITS.WATT_HOUR, max: MAX_ENERGY_WH },
      ),
    );
  }
  // Two powers of the same type: Gladys shows their names, never a generic label.
  if (reading.inputW !== undefined) {
    features.push(
      f(FEATURE.INPUT_POWER, CATEGORIES.ENERGY_SENSOR, TYPES.ENERGY_SENSOR.POWER, {
        unit: UNITS.WATT,
        max: MAX_POWER_W,
      }),
    );
  }
  if (reading.outputW !== undefined) {
    features.push(
      f(FEATURE.OUTPUT_POWER, CATEGORIES.ENERGY_SENSOR, TYPES.ENERGY_SENSOR.POWER, {
        unit: UNITS.WATT,
        max: MAX_POWER_W,
      }),
    );
  }
  if (reading.hasTimeRemaining) {
    features.push(
      f(FEATURE.TIME_REMAINING, CATEGORIES.DURATION, TYPES.DURATION.INTEGER, {
        unit: UNITS.MINUTES,
        max: MAX_MINUTES,
      }),
    );
  }
  if (reading.temperature !== undefined) {
    features.push(
      f(FEATURE.TEMPERATURE, CATEGORIES.DEVICE_TEMPERATURE_SENSOR, TYPES.SENSOR.DECIMAL, {
        unit: UNITS.CELSIUS,
        min: -20,
        max: 80,
      }),
    );
  }
  if (reading.charging !== undefined) {
    features.push(f(FEATURE.CHARGING, CATEGORIES.BATTERY, TYPES.BATTERY.CHARGING, { max: 1 }));
  }
  if (reading.inputDetected !== undefined) {
    features.push(f(FEATURE.INPUT_DETECTED, CATEGORIES.INPUT, TYPES.INPUT.BINARY, { max: 1 }));
  }
  for (const port of PORTS) {
    if (reading.ports[port.key] !== undefined) {
      // Always a command: "Allow port control" is checked when the command
      // arrives, so turning it on later needs no "Update" in Discovery.
      features.push(f(port.key, CATEGORIES.SWITCH, TYPES.SWITCH.BINARY, { max: 1, control: true }));
    }
  }
  return {
    name: `Goal Zero ${identity.model}`,
    external_id: ids.device,
    model: identity.model,
    should_poll: true,
    poll_frequency: POLL_MS,
    params: [{ name: HOST_PARAM, value: yeti.host }],
    features,
  };
}

/**
 * The states of a Yeti, for publishChangedStates. The time to empty or full
 * is unknown (-1) when nothing flows: no state then.
 * @param {object} gladys
 * @param {{ identity: object, reading: object }} yeti
 */
export function buildStates(gladys, yeti) {
  const { identity, reading } = yeti;
  const ids = idsOf(gladys, identity.id);
  const values = {
    [FEATURE.BATTERY_LEVEL]: reading.batteryLevel,
    [FEATURE.ENERGY_STORED]: reading.energyWh,
    [FEATURE.INPUT_POWER]: reading.inputW,
    [FEATURE.OUTPUT_POWER]: reading.outputW,
    [FEATURE.TIME_REMAINING]: reading.minutesRemaining,
    [FEATURE.TEMPERATURE]: reading.temperature,
    [FEATURE.CHARGING]: reading.charging,
    [FEATURE.INPUT_DETECTED]: reading.inputDetected,
    ...reading.ports,
  };
  return Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}
