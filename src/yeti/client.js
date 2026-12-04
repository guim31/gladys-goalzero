// -----------------------------------------------------------------------------
// HTTP client of the local API of a Goal Zero Yeti (Wi-Fi models).
//
// The Yeti serves plain JSON over HTTP on port 80, without authentication:
//   GET  /sysinfo  identity: name, model, firmwareVersion, macAddress
//   GET  /state    the live state (battery, powers, ports...)
//   POST /state    turn ports on or off: { "acPortStatus": 1 }; answers the
//                  new state
// Same requests as the `goalzero` Python library used by Home Assistant. The
// small ESP32 web server of the Yeti does not like parallel requests: the
// library serializes them, so does this client (one request at a time per
// Yeti), with a 10 s timeout.
// -----------------------------------------------------------------------------

/** Why a request failed: `network` (no answer), `invalid` (not a Yeti), `busy` (command dropped). */
export class YetiError extends Error {
  /**
   * @param {'network' | 'invalid' | 'busy'} kind
   * @param {string} message
   */
  constructor(kind, message) {
    super(message);
    this.name = 'YetiError';
    this.kind = kind;
  }
}

const TIMEOUT_MS = 10_000;

// The headers of the Yeti app, as the library sends them on POST.
const HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'Cache-Control': 'no-cache',
};

/** `host` or `host:port`, letters, digits, dots and dashes only (no URL injection). */
const HOST_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?(?::\d{1,5})?$/;

/** @param {string} host */
export function isValidHost(host) {
  return typeof host === 'string' && HOST_PATTERN.test(host);
}

/**
 * @param {string} host address of the Yeti, `192.0.2.10` or `yeti.lan:80`
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs]
 */
export function createYetiClient(host, { fetch: fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (!isValidHost(host)) {
    throw new YetiError('invalid', `Invalid address "${host}"`);
  }
  let queue = Promise.resolve();

  /** One request at a time: the next waits for the previous, whatever its outcome. */
  function serialized(task) {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
  }

  async function request(
    method,
    path,
    body,
    { lenient = false, timeoutMs: limit = timeoutMs } = {},
  ) {
    let response;
    try {
      response = await fetchImpl(`http://${host}${path}`, {
        method,
        headers: body === undefined ? { Accept: 'application/json' } : HEADERS,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(limit),
      });
    } catch (err) {
      const reason =
        err?.name === 'TimeoutError' ? 'no answer' : (err?.cause?.code ?? err?.message ?? 'error');
      throw new YetiError('network', `${host}: ${reason}`);
    }
    if (!response.ok) {
      throw new YetiError('invalid', `${host}${path}: HTTP ${response.status}`);
    }
    let data;
    try {
      data = await response.json();
    } catch {
      if (lenient) {
        // The command was accepted (HTTP 2xx) even without a readable body.
        return {};
      }
      throw new YetiError('invalid', `${host}${path}: not a JSON answer`);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new YetiError('invalid', `${host}${path}: unexpected answer`);
    }
    return data;
  }

  /** A state must carry `thingName`, as the library checks: otherwise not a Yeti. */
  function checkState(data, path) {
    if (!('thingName' in data) || typeof data.socPercent !== 'number') {
      throw new YetiError('invalid', `${host}${path}: not a Goal Zero Yeti state`);
    }
    return data;
  }

  return {
    host,
    /** @returns {Promise<object>} the /sysinfo answer */
    sysinfo: () =>
      serialized(async () => {
        const data = await request('GET', '/sysinfo');
        if (typeof data.macAddress !== 'string' && typeof data.name !== 'string') {
          throw new YetiError('invalid', `${host}/sysinfo: not a Goal Zero Yeti`);
        }
        return data;
      }),
    /** @returns {Promise<object>} the /state answer */
    state: () => serialized(async () => checkState(await request('GET', '/state'), '/state')),
    /**
     * Change ports; resolves with the state the Yeti answers, when it answers one.
     * @param {Record<string, 0 | 1>} payload
     * @returns {Promise<object | undefined>}
     */
    setState: (payload, { deadlineMs } = {}) => {
      const deadline = deadlineMs === undefined ? undefined : Date.now() + deadlineMs;
      return serialized(async () => {
        const left = deadline === undefined ? timeoutMs : deadline - Date.now();
        if (left <= 0) {
          // Waited too long behind other requests: whoever asked has given up.
          throw new YetiError('busy', `${host}: busy, command dropped`);
        }
        const data = await request('POST', '/state', payload, {
          lenient: true,
          timeoutMs: Math.min(timeoutMs, left),
        });
        return 'thingName' in data ? data : undefined;
      });
    },
  };
}
