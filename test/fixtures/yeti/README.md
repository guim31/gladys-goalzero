# Yeti fixtures

Real answers of the local API of Goal Zero Yetis, anonymized (MAC addresses
and names invented, IP address in 192.0.2.0/24, Wi-Fi name replaced):

- `yeti-1400-*.json`: a Yeti 1400 Lithium, firmware 1.5.7, with a Yeti MPPT
  charge controller. From the fixtures of the Home Assistant `goalzero`
  integration (`tests/components/goalzero/fixtures/`, Apache-2.0).
- `yeti-3000-*.json`: a Yeti 3000, firmware 0.7.2, charging. From Nicholas
  Andre's description of the API
  (https://blog.nicholasandre.com/goal-zero-yeti-local-wifi-rest-api/, April
  2020). This older firmware sends no `inputDetected`.
