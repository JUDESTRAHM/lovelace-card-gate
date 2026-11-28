# Card Gate

Put any Home Assistant dashboard card behind a cover. To use the card underneath you first enter a password, tap "Unlock" to confirm, or just tap once. After a set time the cover comes back by itself. No dependencies, one JavaScript file, a visual editor included.

Good for: the garage door or alarm panel on a wall tablet that kids, guests or a wet dog can reach; a thermostat you do not want bumped; any button that should take two deliberate taps.

![Card Gate](https://raw.githubusercontent.com/JUDESTRAHM/lovelace-card-gate/main/screenshot.png)

_The screenshot is rendered from a test page with stand-in cards (see `test/`)._

**This is a guard, not security.** The password is stored in plain text in your dashboard configuration and checked in the browser. It keeps out accidental taps, children and casual guests. It does not protect anything from someone who can read your dashboard config or call Home Assistant services directly. Use Home Assistant user accounts and permissions for real access control.

## Install

HACS: open HACS, search for "Card Gate" under Frontend, download, reload the browser.

Manual: copy `card-gate.js` to `config/www/`, then add a dashboard resource `/local/card-gate.js` of type `JavaScript module`.

## Use

```yaml
type: custom:card-gate
title: Garage door
mode: pin
password: "1234"
relock_after: 30
card:
  type: tile
  entity: cover.garage_door
```

Any card works inside, including cards that other custom cards provide (map, markdown, stacks, picture-elements). The inner card is created once and kept, so its state is not lost when the gate locks and unlocks. While locked it is blurred and cannot be clicked, tabbed to or read by a screen reader.

| Option | Default | Meaning |
| --- | --- | --- |
| `card` | required | The card to guard (any card config with a `type`). |
| `cards` | | A list of cards instead of `card`; shown as a vertical stack. |
| `mode` | `pin` | `pin`: password box. `confirm`: tap, then press Unlock. `tap`: one tap unlocks. |
| `password` | required for `pin` | The password. Numbers are fine (`1234`). `code` is accepted as another name. |
| `title` | "Locked" | Text on the cover. |
| `hint` | | Small text under the title (for example "Ask Dad"). |
| `relock_after` | `30` | Seconds of no activity until it locks again. `0` = stay open until you press the small lock button. Touching the open card restarts the timer. |
| `max_attempts` | `5` | Wrong passwords allowed before a pause. |
| `lockout` | `30` | Seconds the password box is disabled after too many wrong tries. |

When unlocked, a small round lock button in the corner of the card locks it again right away.

## Example dashboard

```yaml
title: Wall tablet
views:
  - title: Home
    sections:
      - type: grid
        cards:
          - type: custom:card-gate
            title: Alarm
            mode: pin
            password: "4321"
            relock_after: 20
            card:
              type: tile
              entity: alarm_control_panel.home
          - type: custom:card-gate
            title: Garage
            mode: confirm
            card:
              type: tile
              entity: cover.garage_door
          - type: custom:card-gate
            title: Thermostat
            mode: tap
            relock_after: 60
            card:
              type: thermostat
              entity: climate.hallway
```

8 more ready-made views (living room, bedroom, kitchen, cameras, security, energy, mobile) are in the Home Dashboard Layout Pack ($9): https://dashpack.judestrahm.workers.dev/

Free dashboard guides with copy-paste YAML: https://dashpack.judestrahm.workers.dev/guides/

## Coming from `custom:love-lock-card`

That card (`CyrisXD/love-lock-card`) says in its README that it is not being worked on, and its last commit is from July 2024. Its open issues describe wrapped cards failing to render (`hui-map-card` and `hui-switch-card` "Custom element doesn't exist", #27, #21, #10), the Markdown card not loading (#28), "Card not showing up" (#25), no way to use it on a kiosk tablet (#18) and the lock icon disappearing after an update (#6). This card is an independent rewrite: it builds the inner card with Home Assistant's own card helpers, so any card type works. Options carry over like this (names taken from that card's README):

1. Change `type: custom:love-lock-card` to `type: custom:card-gate`.
2. Remove the old resource (or uninstall it in HACS) and install this one.
3. Map the options:

| Old option | Here |
| --- | --- |
| `popup: password` | `mode: pin` (the old `popup` name is still accepted) |
| `popup: confirm` | `mode: confirm` |
| `popup: timeout` | `mode: tap` plus `relock_after` (a tap lifts the cover, it comes back after the delay) |
| `password` | `password` |
| `title` | `title` |
| `cards` (list) | `cards` (list) or a single `card` |

4. Check the look: it is a similar idea but not a pixel-identical design. The old "timeout to fade" animation is not copied; the cover simply comes back after `relock_after` seconds.

Honest limits: the unlock state is kept in the page only, so a reload locks everything again. There is no per-user setting; everybody who opens the dashboard sees the same gates.

This project is not affiliated with the author of that card.

## Testing

16 jsdom tests run against a mocked `hass` and mocked card helpers (`npm test`): config validation and old option names, locked and inert state, wrong and right password, lockout, confirm and tap modes, auto re-lock and activity reset, inner card created once and fed `hass`, stacks, inner card errors, escaping and cleanup. A headless Chrome screenshot of the test page was checked by eye (it caught the first version overflowing small cards). Not tested: a real Home Assistant instance, real touch screens, kiosk apps, and the visual editor inside the real dashboard editor.

## More cards by the same author

- [Light Popup Sheet Card](https://github.com/JUDESTRAHM/lovelace-light-popup-sheet-card): bottom-sheet light controls.
- [Light Controls Row](https://github.com/JUDESTRAHM/lovelace-light-controls-row): an entities-card row for lights with sliders, picker and buttons.
- [Desk Height Card](https://github.com/JUDESTRAHM/lovelace-desk-height-card): sit/stand desk card with height presets.
- [Room Banner Card](https://github.com/JUDESTRAHM/lovelace-room-banner-card): linkable room banner with live entity glances.
- [Camera Wall Card](https://github.com/JUDESTRAHM/lovelace-camera-wall-card): one big camera plus thumbnails, jumps to motion.
- [Entity Panel Card](https://github.com/JUDESTRAHM/lovelace-entity-panel-card): more-info controls inline.
- [Glance Weather Card](https://github.com/JUDESTRAHM/lovelace-glance-weather-card): compact weather card.
- [Round Sensor Card](https://github.com/JUDESTRAHM/lovelace-round-sensor-card): circular gauge for one sensor.
- [Energy Wheel Card](https://github.com/JUDESTRAHM/lovelace-energy-wheel-card): solar, grid, home and battery wheel.
- [Media Shelf Card](https://github.com/JUDESTRAHM/lovelace-media-shelf-card): browse albums and playlists as a cover grid.
- [ZHA Device Table Card](https://github.com/JUDESTRAHM/lovelace-zha-device-table-card): sortable Zigbee device table.
- [Board Monitor Card](https://github.com/JUDESTRAHM/lovelace-board-monitor-card): single-board computer status over MQTT.
- [Activity Feed Card](https://github.com/JUDESTRAHM/activity-feed-card): one timeline of entity changes, calendar events and notifications.
- [Radio Picker Card](https://github.com/JUDESTRAHM/lovelace-radio-picker-card): radio station picker.

## Development

```
npm install
npm test
npm run screenshot
```

MIT licensed.
