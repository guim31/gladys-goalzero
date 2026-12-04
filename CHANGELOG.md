# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-04

### Added

- Goal Zero Yeti power stations with Wi-Fi (Yeti Lithium 1400 and 3000, X
  series) in Gladys, over their local API: battery level, energy remaining,
  input and output power, time to empty or full, temperature, charging, input
  detected, and the USB, 12V and AC ports.
- Port control (on/off) behind the "Allow port control" option, off by
  default.
- Scene triggers "Yeti battery low" (5 to 50 %, once per discharge) and "Yeti
  charge complete"; scene action "Switch Yeti ports".
- A "Goal Zero Yeti" dashboard widget: battery gauge, powers, details, one
  button per port.
- Feature names, messages and documentation in English, French, German and
  Spanish.

[Unreleased]: https://github.com/guim31/gladys-goalzero/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-goalzero/releases/tag/v1.0.0
