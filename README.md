# Wiser Devices Panel

A panel-only frontend for the Wiser Home Assistant integration. It uses the
same panel contract and visual language as `wiser-hub-panel`, but focuses on
the devices connected to each hub.

## Navigation

The panel organises discovered registry data in three levels:

1. Wiser hub tabs
2. Wiser room tabs
3. Device cards containing that device's entities and controls

Logical Wiser room devices and physical devices are matched through their
Home Assistant area assignment. Devices that are not attached to a Wiser room
remain accessible in an **Unassigned** tab.

## Features

- Automatic per-hub discovery from Home Assistant's entity and device registries
- A second, keyboard-accessible row of Wiser room tabs
- Separate collapsible cards for every enabled device in the selected room
- Live controls for switches, lights, covers, buttons, selects and numbers
- 24-hour charts for available numeric Wiser sensors in the selected room
- Availability, low-battery, disabled-device and disabled-entity summaries
- Administrator settings for entity visibility and layout
- Responsive desktop and mobile layouts

The panel is installed and updated through the Wiser frontend registry. It does
not register a Lovelace card.

## Development

```bash
npm ci
npx playwright install chromium
npm test
npm run build:dev
```

The generated release asset is `dist/wiser-devices-panel.js`.

## Build commands

Builds format source files with Prettier locally. CI checks formatting before bundling. Test builds also check formatting.

Run from this repository with Node dependencies already installed:

```sh
node scripts/build.mjs --dev
node scripts/build.mjs --release
```

These commands are shared by all Wiser cards and panels. The dev command advances
the development version; the release command prepares its final release version.
The existing `npm run build:dev` and `npm run build:release` aliases also work.
