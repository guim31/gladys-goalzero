// -----------------------------------------------------------------------------
// The integration: Goal Zero Yeti (local Wi-Fi API) -> Gladys, and the ports
// back.
//
// - Discovery: each address of the configuration is read (/sysinfo, /state)
//   -> one Gladys device per Yeti, identified by its MAC address.
// - Refresh: every 30 s, as Home Assistant does. The container reads by
//   itself, on its own timer: the core cannot be trusted to call onPoll for
//   every device (GladysAssistant/Gladys#3198), so onPoll is only a fallback,
//   skipped when the timer has just read the Yeti. Only the Yetis added to
//   Gladys are read, plus the addresses that never answered yet.
// - States: only the changes are published (publishChangedStates), with a
//   heartbeat every 6 hours so a stable value never looks stale.
// - Ports (USB, 12 V, AC): refused unless "Allow port control" is on.
// - Scene triggers: battery under a threshold (once per discharge), charge
//   complete (once per charge).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { DEFAULT_CONFIG, normalizeConfig, parseHosts } from './config.js';
import { POLL_MS, buildDevice, buildStates, idsOf } from './devices.js';
import { MESSAGES, PORT_LABELS, WIDGET_TEXT, all, t } from './i18n.js';
import { createIssueLog } from './issues.js';
import { WIDGET_KEY, buildYetiContent, messageContent } from './widgets.js';
import { YetiError, createYetiClient } from './yeti/client.js';
import { PORTS, parseIdentity, parseState } from './yeti/model.js';

/** Scene trigger keys (manifest `scene_triggers`). */
export const TRIGGER = {
  BATTERY_LOW: 'battery_low',
  CHARGE_COMPLETE: 'charge_complete',
};

/** Manifest action keys (Configuration screen). */
export const ACTION = { TEST_CONNECTION: 'test_connection' };

/** Scene action keys (manifest `scene_actions`). */
export const SCENE_ACTION = { SET_PORTS: 'set_ports' };

/** Thresholds offered by the "battery low" trigger, in %. */
export const LOW_THRESHOLDS = [5, 10, 15, 20, 25, 30, 40, 50];
// A threshold fires again once the battery went back this far above it.
const REARM_MARGIN = 5;
// "Charge complete" fires again once the battery went back under this level.
const FULL_REARM_LEVEL = 95;

const HEARTBEAT_MS = 6 * 60 * 60 * 1000;
// The core waits 5 s for a command (widget buttons too), 30 s for the scene
// action: past these, a queued command is dropped, never sent late.
const SET_VALUE_DEADLINE_MS = 4_000;
const SCENE_ACTION_DEADLINE_MS = 25_000;

/**
 * A failure shown in red by Gladys, in the four languages: the SDK sends
 * `error.message` as the error of the ack.
 */
export class ActionFailure extends Error {
  /** @param {Record<string, string>} text multi-language */
  constructor(text) {
    super(text.en);
    this.name = 'ActionFailure';
    this.message = text;
  }
}

/**
 * Register every handler on the Gladys client.
 * @param {object} gladys GladysIntegration (or the SDK's fake Gladys)
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {() => number} [options.now]
 * @param {boolean} [options.timers] run the refresh timer (tests may turn it off)
 * @param {object} [options.logger]
 */
export function createApp(gladys, options = {}) {
  const {
    fetch: fetchImpl,
    now = () => Date.now(),
    timers = true,
    logger = createLogger({ name: 'goalzero' }),
  } = options;

  let config = normalizeConfig(DEFAULT_CONFIG);
  const issues = createIssueLog(logger);
  /** What is known of each configured address, by address. */
  const yetis = new Map();
  let timer = null;
  let running = false;
  let stopped = false;
  let cycleInFlight = null;
  /** Whether the last connection status sent to Gladys was "connected". */
  let statusConnected = null;

  const lang = () => config.language;

  // --- Yetis -----------------------------------------------------------------

  function entryOf(host) {
    let entry = yetis.get(host);
    if (!entry) {
      entry = {
        host,
        client: createYetiClient(host, fetchImpl ? { fetch: fetchImpl } : {}),
        identity: null,
        reading: null,
        readAt: 0,
        online: undefined,
        armed: null,
        fullFired: false,
        reading$: null,
      };
      yetis.set(host, entry);
    }
    return entry;
  }

  /** Read one Yeti (one read at a time per Yeti); identity on the first read. */
  async function readYeti(entry, { identify = false } = {}) {
    if (entry.reading$) {
      return entry.reading$;
    }
    entry.reading$ = (async () => {
      const firstTime = !entry.identity;
      try {
        const sysinfo = firstTime || identify ? await entry.client.sysinfo() : null;
        const state = await entry.client.state();
        if (sysinfo) {
          const identity = parseIdentity(sysinfo, state);
          if (!identity.id) {
            // Neither a MAC address nor a name: no stable id, not usable.
            throw new YetiError('invalid', `${entry.host}: no MAC address nor name`);
          }
          entry.identity = identity;
        }
        const previous = entry.reading;
        entry.reading = parseState(state);
        entry.readAt = now();
        yetiAnswered(entry);
        return { previous, reading: entry.reading, firstTime };
      } catch (err) {
        yetiFailed(entry, err);
        throw err;
      }
    })();
    try {
      return await entry.reading$;
    } finally {
      entry.reading$ = null;
    }
  }

  function yetiAnswered(entry) {
    if (entry.online === false) {
      issues.ok(`yeti:${entry.host}`, `${describe(entry)} answers again`);
    }
    entry.online = true;
  }

  function yetiFailed(entry, err) {
    entry.online = false;
    issues.fail(`yeti:${entry.host}`, `${describe(entry)} does not answer (${err.message})`);
  }

  const describe = (entry) =>
    entry.identity ? `Goal Zero ${entry.identity.model} at ${entry.host}` : `Yeti at ${entry.host}`;

  /** The ids of the devices the user added to Gladys. */
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));

  const isCreated = (entry, created = createdIds()) =>
    Boolean(entry.identity) && created.has(idsOf(gladys, entry.identity.id).device);

  /**
   * The same Yeti entered under two addresses (IP and host name): only the
   * first address counts, the other is ignored with one warning.
   */
  function isDuplicate(entry) {
    if (!entry.identity) {
      return false;
    }
    for (const other of yetis.values()) {
      if (other === entry) {
        issues.ok(`duplicate:${entry.host}`, `${entry.host} is no longer a duplicate`);
        return false;
      }
      if (other.identity?.id === entry.identity.id) {
        issues.fail(
          `duplicate:${entry.host}`,
          `${entry.host} is the same Yeti as ${other.host}: address ignored`,
        );
        return true;
      }
    }
    return false;
  }

  /** The entry of a device external id (a Yeti read since the start). */
  function entryOfDevice(externalId) {
    for (const entry of yetis.values()) {
      if (
        entry.identity &&
        idsOf(gladys, entry.identity.id).device === externalId &&
        !isDuplicate(entry)
      ) {
        return entry;
      }
    }
    return undefined;
  }

  /** The name the user gave the Yeti in Gladys, or the published one. */
  function nameOf(entry) {
    const externalId = idsOf(gladys, entry.identity.id).device;
    const device = (gladys.devices ?? []).find((d) => d.external_id === externalId);
    return device?.name ?? `Goal Zero ${entry.identity.model}`;
  }

  // --- Publishing ------------------------------------------------------------

  async function publishDevices() {
    const devices = [...yetis.values()]
      .filter((entry) => entry.identity && entry.reading && !isDuplicate(entry))
      .map((entry) => buildDevice(gladys, entry, lang()));
    await gladys.publishDiscoveredDevices(devices);
    return devices;
  }

  async function publishStates(entry) {
    if (!entry.identity || !entry.reading) {
      return;
    }
    const result = await gladys.publishChangedStates(buildStates(gladys, entry), {
      heartbeat: HEARTBEAT_MS,
    });
    if (result?.count > 0) {
      logger.debug(`${describe(entry)}: ${result.count} state(s) published`);
      gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async function updateConnectionStatus() {
    const entries = [...yetis.values()];
    const connected = entries.some((entry) => entry.online !== false);
    if (connected === statusConnected) {
      return;
    }
    statusConnected = connected;
    const reason = entries.length === 1 ? entries[0].host : `${entries.length} addresses`;
    await gladys
      .setConnectionStatus(connected, connected ? undefined : all(MESSAGES.unreachable, { reason }))
      .catch((err) => logger.debug(`Connection status refused (${err.message})`));
  }

  // --- Scene events ----------------------------------------------------------

  /** The events of a new reading: battery under a threshold, charge complete. */
  async function fireEvents(entry, previous, reading) {
    const level = reading.batteryLevel;
    if (level === undefined) {
      return;
    }
    if (!previous || !entry.armed) {
      // First reading: arm the thresholds above the current level only, so a
      // restart with a low battery does not fire again.
      entry.armed = new Set(LOW_THRESHOLDS.filter((threshold) => level > threshold));
      entry.fullFired = level >= 100;
      return;
    }
    const events = [];
    const deviceId = idsOf(gladys, entry.identity.id).device;
    const name = nameOf(entry);
    // The biggest threshold first: a scene on 20 % runs before one on 10 %.
    for (const threshold of [...LOW_THRESHOLDS].reverse()) {
      if (entry.armed.has(threshold) && level <= threshold) {
        entry.armed.delete(threshold);
        events.push([
          TRIGGER.BATTERY_LOW,
          {
            device: deviceId,
            // A filter (multi_select: compared as a string by the core) and a
            // variable (number): the core coerces each side.
            threshold,
            device_name: name,
            battery_level: level,
          },
        ]);
        logger.info(`${describe(entry)}: battery at ${level} %, under ${threshold} %`);
      } else if (!entry.armed.has(threshold) && level >= threshold + REARM_MARGIN) {
        entry.armed.add(threshold);
      }
    }
    // Full: at 100 %, or the charge stops at 99 % with the input still there
    // (some firmwares never show 100; 0.7.x has no inputDetected: input power).
    const full =
      level >= 100 ||
      (previous.charging === 1 &&
        reading.charging === 0 &&
        (reading.inputDetected === 1 ||
          (reading.inputDetected === undefined && (reading.inputW ?? 0) > 0)) &&
        level >= 99);
    if (!entry.fullFired && full) {
      entry.fullFired = true;
      events.push([
        TRIGGER.CHARGE_COMPLETE,
        {
          device: deviceId,
          device_name: name,
          battery_level: level,
          energy_stored: reading.energyWh ?? null,
        },
      ]);
      logger.info(`${describe(entry)}: charge complete`);
    } else if (entry.fullFired && level < FULL_REARM_LEVEL) {
      entry.fullFired = false;
    }
    for (const [key, data] of events) {
      try {
        await gladys.publishSceneEvent(key, data);
      } catch (err) {
        logger.warn(`Scene event ${key} refused (${err.message})`);
      }
    }
  }

  // --- Cycle -----------------------------------------------------------------

  /** Read one Yeti, fire its events, publish its states. Throws on failure. */
  async function refresh(entry) {
    const { previous, reading, firstTime } = await readYeti(entry);
    if (firstTime) {
      logger.info(`Found ${describe(entry)}`);
      await publishDevices();
    }
    await fireEvents(entry, previous, reading);
    if (isCreated(entry)) {
      await publishStates(entry);
    }
  }

  /** One refresh of every Yeti to read. Never throws. */
  async function cycle() {
    if (cycleInFlight) {
      return cycleInFlight;
    }
    cycleInFlight = (async () => {
      if (gladys.connected === false || yetis.size === 0) {
        return;
      }
      const created = createdIds();
      for (const entry of yetis.values()) {
        // A Yeti not added to Gladys is not read again once found.
        if (entry.identity && (!isCreated(entry, created) || isDuplicate(entry))) {
          continue;
        }
        // Read less than half a period ago (core onPoll, a command): skipped.
        if (entry.identity && now() - entry.readAt < POLL_MS / 2) {
          continue;
        }
        try {
          await refresh(entry);
        } catch (err) {
          if (!(err instanceof YetiError)) {
            logger.error(`Refresh of ${describe(entry)} failed`, err);
          }
        }
      }
      await updateConnectionStatus();
    })();
    try {
      await cycleInFlight;
    } finally {
      cycleInFlight = null;
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (!timers || stopped) {
      return;
    }
    timer = setTimeout(async () => {
      timer = null;
      await cycle();
      schedule();
    }, POLL_MS);
    timer.unref?.();
  }

  // --- Start -----------------------------------------------------------------

  /**
   * (Re)start: read every configured Yeti, publish the devices, then refresh
   * on the timer. Called on connection and on a new configuration.
   */
  async function start() {
    stopped = false;
    clearTimeout(timer);
    timer = null;
    statusConnected = null;
    const { valid, invalid } = parseHosts(config.hosts);
    for (const host of [...yetis.keys()]) {
      if (!valid.includes(host)) {
        yetis.delete(host);
      }
    }
    if (invalid.length > 0) {
      logger.warn(`Ignoring ${invalid.length} invalid address(es) of the configuration`);
    }
    if (valid.length === 0) {
      logger.info('Not configured yet: waiting for the address of a Yeti');
      await gladys.publishDiscoveredDevices([]);
      await gladys.setConnectionStatus(
        false,
        invalid.length > 0
          ? all(MESSAGES.invalidHosts, { hosts: invalid.join(', ') })
          : MESSAGES.notConfigured,
      );
      return;
    }
    for (const host of valid) {
      const entry = entryOf(host);
      try {
        const { previous, reading, firstTime } = await readYeti(entry, { identify: true });
        if (firstTime) {
          logger.info(`Found ${describe(entry)}`);
        }
        await fireEvents(entry, previous, reading);
      } catch (err) {
        if (!(err instanceof YetiError)) {
          logger.error(`Reading ${describe(entry)} failed`, err);
        }
      }
    }
    const devices = await publishDevices();
    logger.info(`${devices.length} of ${valid.length} Yeti(s) answered`);
    await updateConnectionStatus();
    for (const entry of yetis.values()) {
      if (isCreated(entry)) {
        await publishStates(entry);
      }
    }
    gladys.requestWidgetRefresh(WIDGET_KEY);
    schedule();
  }

  // --- Ports -----------------------------------------------------------------

  /**
   * Switch ports of a Yeti, then publish the state it answers.
   * @param {object | undefined} entry
   * @param {Record<string, 0 | 1>} wanted port key -> 0/1
   * @param {number} deadlineMs past this delay (queue included), the command is
   *   dropped rather than sent late: Gladys has already shown it failed
   */
  async function setPorts(entry, wanted, deadlineMs) {
    if (!config.allow_control) {
      throw new ActionFailure(MESSAGES.controlDisabled);
    }
    if (!entry?.identity || !entry.reading) {
      throw new ActionFailure(MESSAGES.unknownDevice);
    }
    const payload = {};
    for (const port of PORTS) {
      if (wanted[port.key] === undefined) {
        continue;
      }
      if (entry.reading.ports[port.key] === undefined) {
        throw new ActionFailure(MESSAGES.noPort);
      }
      payload[port.field] = wanted[port.key];
    }
    if (Object.keys(payload).length === 0) {
      throw new ActionFailure(MESSAGES.noPortChosen);
    }
    const changes = Object.entries(wanted)
      .map(([key, value]) => `${t(PORT_LABELS[key], 'en')} ${value ? 'on' : 'off'}`)
      .join(', ');
    try {
      const answered = await entry.client.setState(payload, { deadlineMs });
      if (answered) {
        entry.reading = parseState(answered);
        entry.readAt = now();
        yetiAnswered(entry);
      } else {
        // No state in the answer: read it.
        await readYeti(entry);
      }
      // No scene event from here: the next cycle evaluates the new reading
      // (an action never fires a trigger by itself, no scene loop).
    } catch (err) {
      if (err instanceof YetiError) {
        if (err.kind === 'network') {
          yetiFailed(entry, err);
          await updateConnectionStatus();
        }
        logger.info(`${describe(entry)}: ${changes} failed (${err.message})`);
        throw new ActionFailure(all(MESSAGES.commandFailed, { reason: err.message }));
      }
      throw err;
    }
    if (isCreated(entry)) {
      await publishStates(entry);
    }
    gladys.requestWidgetRefresh(WIDGET_KEY);
    // The Yeti answers its real state: a port it refused (empty battery,
    // inverter overloaded) is not a success.
    const refused = Object.keys(wanted).filter((key) => entry.reading.ports[key] !== wanted[key]);
    if (refused.length > 0) {
      logger.info(`${describe(entry)}: ${changes} refused by the Yeti`);
      throw new ActionFailure(
        all(MESSAGES.portRefused, {
          ports: Object.fromEntries(
            ['en', 'fr', 'de', 'es'].map((language) => [
              language,
              refused.map((key) => t(PORT_LABELS[key], language)).join(', '),
            ]),
          ),
        }),
      );
    }
    logger.info(`${describe(entry)}: ${changes}`);
  }

  // --- Handlers --------------------------------------------------------------

  gladys.onScanRequest(async () => {
    logger.info('Scan requested: reading the configured Yetis');
    for (const host of parseHosts(config.hosts).valid) {
      try {
        await readYeti(entryOf(host), { identify: true });
      } catch {
        // Said by readYeti, once.
      }
    }
    await publishDevices();
    await updateConnectionStatus();
  });

  gladys.onPoll(async (device) => {
    // Fallback of the container's own timer: skipped when it just read the Yeti.
    const entry = entryOfDevice(device.external_id);
    if (!entry) {
      return;
    }
    if (now() - entry.readAt < POLL_MS / 2) {
      logger.debug(`onPoll: ${describe(entry)} read ${now() - entry.readAt} ms ago, skipped`);
      return;
    }
    try {
      await refresh(entry);
    } catch {
      // Said by readYeti, once.
    }
    await updateConnectionStatus();
  });

  gladys.onDeviceCreated(async (device) => {
    // Gladys dropped the states sent before the device existed: send them
    // again now, from a fresh read when the last one is old.
    const entry = entryOfDevice(device.external_id);
    if (!entry) {
      return;
    }
    try {
      if (now() - entry.readAt >= POLL_MS) {
        await refresh(entry);
      } else {
        await publishStates(entry);
      }
    } catch {
      // Said by readYeti, once; published at the next cycle.
    }
    gladys.requestWidgetRefresh(WIDGET_KEY);
  });

  gladys.onDeviceUpdated(async () => {
    gladys.requestWidgetRefresh(WIDGET_KEY);
  });

  gladys.onDeviceDeleted(async () => {
    gladys.requestWidgetRefresh(WIDGET_KEY);
  });

  gladys.onSetValue(async (device, feature, value) => {
    const port = PORTS.find((p) => feature.external_id.endsWith(`:${p.key}`));
    if (!port) {
      throw new Error(`No command for ${feature.external_id}`);
    }
    const entry = entryOfDevice(device.external_id);
    logger.debug(`Command: ${port.key} ${Number(value) ? 'on' : 'off'}`);
    try {
      // The core waits 5 s for the answer of a command.
      await setPorts(entry, { [port.key]: Number(value) ? 1 : 0 }, SET_VALUE_DEADLINE_MS);
    } catch (err) {
      if (err instanceof ActionFailure) {
        // Put the real state back on the switch, and say why in the
        // configured language (the core shows a plain string here).
        if (entry?.identity) {
          gladys.forgetPublishedStates(feature.external_id);
          await publishStates(entry).catch(() => {});
        }
        throw new Error(t(err.message, lang()), { cause: err });
      }
      throw err;
    }
  });

  gladys.onAction(ACTION.TEST_CONNECTION, async () => {
    logger.info('Action: test the connection');
    const { valid, invalid } = parseHosts(config.hosts);
    if (invalid.length > 0) {
      throw new ActionFailure(all(MESSAGES.invalidHosts, { hosts: invalid.join(', ') }));
    }
    if (valid.length === 0) {
      throw new ActionFailure(MESSAGES.notConfigured);
    }
    const found = [];
    let lastError = null;
    // In parallel: different Yetis, and a dead one takes up to 10 s.
    await Promise.all(
      valid.map(async (host) => {
        const entry = entryOf(host);
        try {
          await readYeti(entry, { identify: true });
          found.push(`${entry.identity.model} (${host})`);
        } catch (err) {
          lastError = err;
        }
      }),
    );
    await publishDevices();
    await updateConnectionStatus();
    if (found.length === 0) {
      throw new ActionFailure(
        all(MESSAGES.unreachable, { reason: lastError?.message ?? valid.join(', ') }),
      );
    }
    return all(MESSAGES.connected, { count: found.length, names: found.join(', ') });
  });

  gladys.onSceneAction(SCENE_ACTION.SET_PORTS, async (fields = {}) => {
    const wanted = {};
    for (const port of PORTS) {
      const choice = fields[port.key];
      if (choice === 'on' || choice === 'off') {
        wanted[port.key] = choice === 'on' ? 1 : 0;
      }
    }
    logger.debug(`Scene action: set ports ${JSON.stringify(wanted)}`);
    const entry = entryOfDevice(fields.device);
    await setPorts(entry, wanted, SCENE_ACTION_DEADLINE_MS);
    return {};
  });

  gladys.onWidgetGet(WIDGET_KEY, async ({ settings = {}, language = 'en' }) => {
    const language4 = ['en', 'fr', 'de', 'es'].includes(language) ? language : 'en';
    if (parseHosts(config.hosts).valid.length === 0) {
      return messageContent(WIDGET_TEXT.notConfigured, language4);
    }
    // A chosen Yeti that is gone (address removed) never shows another one.
    const entry = settings.device
      ? entryOfDevice(settings.device)
      : [...yetis.values()].find((e) => e.identity && e.reading && !isDuplicate(e));
    if (!entry?.reading) {
      return messageContent(WIDGET_TEXT.noData, language4);
    }
    if (!isCreated(entry) && now() - entry.readAt >= POLL_MS) {
      // Not in Gladys: the timer does not read it, the widget does.
      try {
        await readYeti(entry);
      } catch {
        // Shown as "not answering".
      }
    }
    let portFeatures = null;
    if (config.allow_control && settings.show_ports !== false && isCreated(entry)) {
      const externalId = idsOf(gladys, entry.identity.id).device;
      const device = gladys.devices.find((d) => d.external_id === externalId);
      const existing = new Set((device?.features ?? []).map((f) => f.external_id));
      portFeatures = {};
      for (const port of PORTS) {
        const featureId = idsOf(gladys, entry.identity.id).feature(port.key);
        if (existing.has(featureId)) {
          portFeatures[port.key] = featureId;
        }
      }
    }
    return buildYetiContent({
      yeti: entry,
      language: language4,
      online: entry.online !== false,
      portFeatures,
      showDetails: settings.show_details !== false,
      ttlSeconds: POLL_MS / 1000,
    });
  });

  gladys.onConfigUpdated(async (raw) => {
    logger.info('Configuration updated');
    const previous = config;
    config = normalizeConfig(raw);
    if (previous.language !== config.language || previous.hosts !== config.hosts) {
      await start();
    } else {
      gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  });

  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      if (!running) {
        running = true;
        await start();
      } else {
        // A reconnection to Gladys: the Yetis did not change.
        schedule();
        await cycle();
      }
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys.setConnectionStatus(false, MESSAGES.initFailed).catch(() => {});
    }
  });

  return {
    /** One refresh cycle, as the timer runs it. */
    cycle,
    start,
    /** Stop the timer (shutdown, tests). */
    stop() {
      stopped = true;
      clearTimeout(timer);
      timer = null;
    },
    /** For the tests. */
    get yetis() {
      return yetis;
    },
    get config() {
      return config;
    },
  };
}
