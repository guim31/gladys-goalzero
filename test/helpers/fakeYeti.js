// -----------------------------------------------------------------------------
// A fake Goal Zero Yeti: a real HTTP server on 127.0.0.1 answering like the
// local API the `goalzero` Python library talks to (GET /sysinfo, GET /state,
// POST /state answering the new state), from the real answers of
// test/fixtures/yeti/. Tests reach it through the real client and the real
// fetch; nothing leaves the machine.
//
// Also runnable alone, for the Docker test (node --test imports this file
// too: only the variable starts the server):
//   FAKE_YETI_PORT=80 node test/helpers/fakeYeti.js [1400|3000]
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/yeti/${name}.json`, import.meta.url), 'utf8'));

export const MODELS = {
  1400: { sysinfo: fixture('yeti-1400-sysinfo'), state: fixture('yeti-1400-state') },
  3000: { sysinfo: fixture('yeti-3000-sysinfo'), state: fixture('yeti-3000-state') },
};

const PORT_FIELDS = ['usbPortStatus', 'v12PortStatus', 'acPortStatus'];

/**
 * @param {object} [options]
 * @param {'1400' | '3000'} [options.model]
 * @param {number} [options.port] 0: any free port
 * @param {string} [options.bind]
 */
export async function startFakeYeti({ model = '1400', port = 0, bind = '127.0.0.1' } = {}) {
  const yeti = {
    sysinfo: structuredClone(MODELS[model].sysinfo),
    state: structuredClone(MODELS[model].state),
    /** Every request: `GET /state`, `POST /state {"acPortStatus":1}`. */
    requests: [],
    /** 'refuse' (connection reset), 'garbage' (not JSON), 'other' (JSON, not a Yeti), 'empty-post'. */
    failure: null,
    /** Ports the Yeti refuses to switch (it answers its unchanged state). */
    stuck: new Set(),
  };

  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      yeti.requests.push(`${req.method} ${req.url}${body ? ` ${body}` : ''}`);
      if (yeti.failure === 'refuse') {
        req.socket.destroy();
        return;
      }
      const send = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
      };
      if (yeti.failure === 'garbage') {
        send(200, '<html>router login</html>');
        return;
      }
      if (yeti.failure === 'other') {
        send(200, { hello: 'world' });
        return;
      }
      if (req.method === 'GET' && req.url === '/sysinfo') {
        send(200, yeti.sysinfo);
      } else if (req.method === 'GET' && req.url === '/state') {
        send(200, yeti.state);
      } else if (req.method === 'POST' && req.url === '/state') {
        let payload;
        try {
          payload = JSON.parse(body);
        } catch {
          send(400, { error: 'bad json' });
          return;
        }
        for (const field of PORT_FIELDS) {
          if ((payload[field] === 0 || payload[field] === 1) && !yeti.stuck.has(field)) {
            yeti.state[field] = payload[field];
          }
        }
        if (yeti.failure === 'empty-post') {
          res.writeHead(200);
          res.end();
          return;
        }
        send(200, yeti.state);
      } else {
        send(404, { error: 'not found' });
      }
    });
  });
  await new Promise((resolve) => server.listen(port, bind, resolve));
  yeti.host = `127.0.0.1:${server.address().port}`;
  yeti.close = () =>
    new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(() => resolve());
    });
  return yeti;
}

/** An address where nothing answers (connection refused). */
export async function deadHost() {
  const yeti = await startFakeYeti();
  await yeti.close();
  return yeti.host;
}

if (process.env.FAKE_YETI_PORT && process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.FAKE_YETI_PORT);
  const yeti = await startFakeYeti({ model: process.argv[2] ?? '1400', port, bind: '0.0.0.0' });
  console.log(`Fake Yeti ${yeti.sysinfo.model} listening on port ${port}`);
}
