// -----------------------------------------------------------------------------
// PURE: the "Goal Zero Yeti" dashboard widget. No I/O.
//
// One Yeti: the battery level as a gauge, the input and output powers as
// tiles, then a status list (charging or on battery, time to full or empty,
// energy remaining, temperature) and, when port control is allowed, one
// button per port. The buttons are bound to the port features
// (`device_feature` + `value`): a tap goes through onSetValue like the switch
// of the device, so they only show once the Yeti is added to Gladys. The
// state of a port is told by the icon, never by the button style (invisible
// in dark mode, Gladys#3153).
//
// Core budget: 8 components, 6 tiles, 1 status, 4 buttons; this widget uses
// at most 7. The content is localized from the language Gladys sends.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { PORT_LABELS, WIDGET_TEXT, t } from './i18n.js';
import { PORTS } from './yeti/model.js';

export const WIDGET_KEY = 'yeti';

function batteryColor(level) {
  if (level < 20) {
    return WIDGET_COLORS.DANGER;
  }
  if (level < 50) {
    return WIDGET_COLORS.WARNING;
  }
  return WIDGET_COLORS.SUCCESS;
}

/** `95 min` -> `1 h 35`, `30 min`, `2 d 3 h`: short enough for a status row. */
export function formatDuration(minutes) {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
  }
  return `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

const fmt = (value, decimals = 0) =>
  Number(value.toFixed(decimals)).toLocaleString('en-US', { maximumFractionDigits: decimals });

/** One sentence instead of the Yeti (not configured, no answer yet). */
export function messageContent(text, language) {
  return {
    ttl_seconds: 60,
    components: [{ type: 'text', variant: 'body', text: t(text, language) }],
  };
}

/**
 * @param {object} options
 * @param {{ reading: object }} options.yeti last reading of the Yeti
 * @param {string} options.language
 * @param {boolean} options.online whether the last read succeeded
 * @param {Record<string, string> | null} options.portFeatures port key -> feature
 *   external id, when the buttons are allowed and the Yeti is in Gladys
 * @param {boolean} [options.showDetails]
 * @param {number} [options.ttlSeconds]
 */
export function buildYetiContent({
  yeti,
  language,
  online,
  portFeatures = null,
  showDetails = true,
  ttlSeconds = 30,
}) {
  const text = (key) => t(WIDGET_TEXT[key], language);
  const { reading } = yeti;
  const components = [];

  if (reading.batteryLevel !== undefined) {
    components.push({
      type: 'gauge',
      label: text('battery'),
      value: reading.batteryLevel,
      min: 0,
      max: 100,
      unit: '%',
      color: online ? batteryColor(reading.batteryLevel) : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (reading.inputW !== undefined) {
    components.push({
      type: 'value',
      label: text('input'),
      value: Math.round(reading.inputW),
      unit: 'W',
      icon: 'log-in',
      color: reading.inputW > 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (reading.outputW !== undefined) {
    components.push({
      type: 'value',
      label: text('output'),
      value: Math.round(reading.outputW),
      unit: 'W',
      icon: 'log-out',
      color: reading.outputW > 0 ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.NEUTRAL,
    });
  }

  const items = [];
  if (!online) {
    items.push({
      label: text('state'),
      value: text('offline'),
      icon: 'wifi-off',
      color: WIDGET_COLORS.DANGER,
    });
  }
  if (showDetails) {
    const charging = reading.charging === 1;
    if (online && reading.charging !== undefined) {
      items.push({
        label: text('state'),
        value: text(charging ? 'charging' : 'discharging'),
        icon: charging ? 'battery-charging' : 'battery',
        color: charging ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.INFO,
      });
    }
    if (online && reading.minutesRemaining !== undefined) {
      items.push({
        label: text(charging ? 'toFull' : 'toEmpty'),
        value: formatDuration(reading.minutesRemaining),
        icon: 'clock',
      });
    }
    if (reading.energyWh !== undefined) {
      items.push({ label: text('stored'), value: `${fmt(reading.energyWh)} Wh`, icon: 'zap' });
    }
    if (reading.temperature !== undefined) {
      items.push({
        label: text('temperature'),
        value: `${fmt(reading.temperature, 1)} °C`,
        icon: 'thermometer',
      });
    }
  }
  if (items.length > 0) {
    components.push({ type: 'status', items });
  }

  if (portFeatures && online) {
    for (const port of PORTS) {
      const state = reading.ports[port.key];
      if (state === undefined || !portFeatures[port.key]) {
        continue;
      }
      components.push({
        type: 'button',
        label: t(PORT_LABELS[port.key], language),
        icon: state === 1 ? 'check-circle' : 'circle',
        style: 'secondary',
        device_feature: portFeatures[port.key],
        // A tap toggles the port.
        value: state === 1 ? 0 : 1,
      });
    }
  }

  return { ttl_seconds: ttlSeconds, components };
}
