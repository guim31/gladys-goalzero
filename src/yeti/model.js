// -----------------------------------------------------------------------------
// PURE: the answers of a Yeti -> plain values. No I/O.
//
// Field names of /state, as the Yeti sends them (Home Assistant reads the
// same): socPercent (%), whStored (Wh left in the battery), wattsIn and
// wattsOut (W), timeToEmptyFull (minutes to empty when discharging, to full
// when charging, -1 when unknown), temperature (°C), isCharging and
// inputDetected (0/1), and the three port switches usbPortStatus,
// v12PortStatus, acPortStatus (0/1). Older firmwares (0.7.x) do not send
// inputDetected: a missing field is left undefined, never invented.
// -----------------------------------------------------------------------------

/** The ports Gladys can switch: feature key -> field of the API. */
export const PORTS = [
  { key: 'usb_port', field: 'usbPortStatus' },
  { key: 'v12_port', field: 'v12PortStatus' },
  { key: 'ac_port', field: 'acPortStatus' },
];

const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const flag = (value) => (value === 0 || value === 1 ? value : undefined);

/**
 * The identity of a Yeti from /sysinfo (and /state for the fallbacks).
 * @param {object} sysinfo
 * @param {object} [state]
 */
export function parseIdentity(sysinfo, state = {}) {
  const mac = normalizeMac(sysinfo.macAddress);
  const thingName = String(sysinfo.name ?? state.thingName ?? '').trim();
  // The MAC address is the identity Home Assistant uses too; the thing name
  // ("yeti" + the MAC digits) is the fallback.
  const id = mac || thingName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return {
    id,
    mac,
    thingName,
    model: String(sysinfo.model ?? '').trim() || 'Yeti',
    firmware: String(sysinfo.firmwareVersion ?? state.firmwareVersion ?? '').trim(),
  };
}

/** `AA:BB:CC:DD:EE:FF`, `aabbccddeeff` -> `aabbccddeeff`; '' when not a MAC. */
export function normalizeMac(raw) {
  const hex = String(raw ?? '')
    .toLowerCase()
    .replace(/[^0-9a-f]/g, '');
  return hex.length === 12 ? hex : '';
}

/**
 * The live values of a /state answer.
 * @param {object} state
 */
export function parseState(state) {
  const soc = number(state.socPercent);
  const minutes = number(state.timeToEmptyFull);
  const ports = {};
  for (const port of PORTS) {
    ports[port.key] = flag(state[port.field]);
  }
  return {
    // The library caps it at 100 too: some firmwares report 101 when full.
    batteryLevel: soc === undefined ? undefined : Math.max(0, Math.min(100, Math.round(soc))),
    energyWh: number(state.whStored),
    inputW: number(state.wattsIn),
    outputW: number(state.wattsOut),
    // The field exists (a feature is published) even while its value is unknown.
    hasTimeRemaining: minutes !== undefined,
    minutesRemaining: minutes === undefined || minutes < 0 ? undefined : Math.round(minutes),
    temperature: number(state.temperature),
    charging: flag(state.isCharging),
    inputDetected: flag(state.inputDetected),
    ports,
    firmware: typeof state.firmwareVersion === 'string' ? state.firmwareVersion : undefined,
  };
}
