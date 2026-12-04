# Goal Zero Yeti for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration for
**Goal Zero Yeti** power stations with Wi-Fi (Yeti Lithium 1400 and 3000,
X series), over their **local** HTTP API: no Goal Zero account, no cloud.

> **Developed without the hardware: feedback welcome.** The integration is
> tested against real answers of the Yeti (Home Assistant fixtures, Nicholas
> Andre's description of the API), not on a Yeti.

## What it does

- One Gladys device per Yeti, identified by its MAC address: battery level,
  energy remaining (Wh), input and output power, time to empty or full,
  temperature, charging, input detected, and the **USB, 12V and AC** ports.
- Reads every 30 seconds (as Home Assistant does), publishes only the
  changes.
- Port control (on/off) behind the **Allow port control** option, off by
  default.
- Scene triggers: **battery low** (5 to 50 %, once per discharge) and
  **charge complete** (once per charge). Scene action: **switch several
  ports** in one command.
- A dashboard widget: battery gauge, powers, details, one button per port.
- Feature names and messages in English, French, German and Spanish.

## Requirements

- Gladys 5.1.0 or later.
- A Yeti joined to your Wi-Fi with the Goal Zero app, reachable from Gladys,
  ideally with a fixed IP address. The Yeti 300/500/700 and the Yeti PRO use
  another protocol: not supported.

## Installation

In Gladys: **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-goalzero`. Then enter the IP address of the
Yeti in the configuration, click **Test the connection**, and add the Yeti
from the **Discovery** tab. Full documentation: [`docs/en.md`](docs/en.md)
([fr](docs/fr.md), [de](docs/de.md), [es](docs/es.md)).

## Limits

- The local API of the Yeti is undocumented and has no password: anyone on
  the network can read it and switch the ports.
- No network discovery: the address is entered by hand.
- One request at a time per Yeti, every 30 seconds.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run the integration against fake Yetis (real HTTP on 127.0.0.1,
`test/helpers/fakeYeti.js`) and the SDK's fake Gladys. The fake Yeti also
runs alone: `FAKE_YETI_PORT=8080 node test/helpers/fakeYeti.js 1400`.

## Credits

- The [`goalzero`](https://github.com/tkdrob/goalzero) Python library by
  Robert Hillis (MIT) and the Home Assistant
  [`goalzero`](https://github.com/home-assistant/core/tree/dev/homeassistant/components/goalzero)
  integration (Apache-2.0): request format; the test answers of Home
  Assistant are reused in `test/fixtures/yeti/`.
- [Nicholas Andre](https://blog.nicholasandre.com/goal-zero-yeti-local-wifi-rest-api/)
  for the description of the local API.

- Cover: the Goal Zero logo, from the
  [Home Assistant brands](https://github.com/home-assistant/brands/tree/master/core_integrations/goalzero)
  repository.

Goal Zero and Yeti are trademarks of their owner. This project is not
affiliated with Goal Zero.

## License

Apache-2.0, see [LICENSE](LICENSE).
