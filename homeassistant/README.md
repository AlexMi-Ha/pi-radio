# Pi Radio — Home Assistant integration

A custom Home Assistant integration for the pi-radio firmware's REST API. Exposes the radio
as a `media_player` plus supporting entities for presets, bluetooth status, and diagnostics.

## Installation

Copy `custom_components/pi_radio` into your Home Assistant config directory, so you end up with:

```
<config>/custom_components/pi_radio/
```

Restart Home Assistant.

## Configuration

Settings → Devices & Services → Add Integration → "Pi Radio".

- **Host**: the radio's hostname or IP address.
- **Port**: the firmware's API port (default `4200`).
- **Name**: friendly name for the device (default "Pi Radio").

The polling interval (default 10s) can be changed afterwards from the integration's
"Configure" option.

## Entities

- `media_player.*` — power (on/off), volume, mute, source (Internet Radio / Bluetooth),
  now-playing title/artist. There is no play/pause — the firmware only has power and mode.
- `select.*_preset` — selects among the 5 internet_radio presets. Unavailable while in
  Bluetooth mode, since presets don't apply there.
- `switch.*_bluetooth_mode` — on = Bluetooth mode, off = Internet Radio mode. A simpler
  dashboard/automation toggle than `media_player`'s `select_source` for just flipping modes.
- `sensor.*_now_playing` — current now-playing title as its state, with subtitle/loading as
  attributes. Easier to put on its own dashboard tile than reading `media_player`'s
  `media_title` attribute.
- `binary_sensor.*_bluetooth_connected` / `*_bluetooth_pairing` — read-only bluetooth status.
  There's currently no way to trigger pairing over the API, so there's no pairing button.
- Diagnostic sensors (disabled by default except CPU temperature): CPU frequency, last boot
  time, memory/disk used percentage, wifi signal. Enable the ones you want from the entity's
  settings.

## Known limitations

- The device is identified by `host:port`; if the Pi's IP changes (e.g. DHCP reassignment),
  you'll need to reconfigure the integration.
- Editing preset names/stations is not exposed here — use the radio's own web UI for that.
- The firmware's API has no authentication, CORS, or TLS — this integration talks to it the
  same way the radio's own web UI does, over plain HTTP on the local network.
