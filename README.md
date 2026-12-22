# WM3FanControl

A lightweight, open-source **Decky Loader v4** plugin focused exclusively on **fan control and custom fan curve profiles** for Linux gaming handhelds—without TDP, CPU, GPU, or Steam Quick Access Menu patching bloat.

Because it only manages fan control, it runs cleanly alongside dedicated power/TDP plugins such as **SimpleDeckyTDP**.

## Features

- **Decky Loader v4 native**: Built on `@decky/ui@^5.0.4` and `@decky/api@^1.2.0` with no Webpack or Steam UI monkey-patching.
- **Reliable backend control loop**: Runs a 1-second `asyncio` loop in Python with 3% PWM hysteresis so your fan curves stay active even if SteamUI restarts, and automatically restores hardware **Auto** fan control when disabled or unloaded.
- **Named reusable profiles**: Create, edit, rename, and delete **Auto**, **Fixed %**, and **Custom Curve** profiles.
- **Touch & gamepad curve editor**: Tap/drag points directly on the graph or fine-tune temperature (`°C`) and speed (`%`) points with D-pad/gamepad buttons and sliders.
- **Multi-fan support**: Independently assign profiles to each fan (such as `Internal` and `External` on the GPD WIN Max 3 `G1638-01` and GPD Win 5).
- **Per-game overrides**: Keep a global default profile and optionally toggle custom per-game fan profiles while in a game.

## Requirements

- **Decky Loader v4.0.0+** installed on a Linux handheld (SteamOS, CachyOS, Bazzite, etc.).
- **Root privileges** (`"flags": ["root"]` in `plugin.json`) for Embedded Controller (EC) and `hwmon` fan register access.

## Supported Hardware

WM3FanControl ships with EC and `hwmon` fan definitions under [`py_modules/fan_config/`](py_modules/fan_config/), including:

- **GPD**: WIN Max 3 (`G1638-01`, dual-fan `Internal` + `External`), Win 5, Win 4, Win Mini, Win Max 2, `gpdfan`
- **AYANEO**: AYANEO 2, Air, Air Plus, `aynec`
- **OneXPlayer / AOKZOE**: OneXPlayer Mini, OneXPlayer 2, AOKZOE A1, `oxpec`
- **ASUS / MSI / Valve**: ASUS ROG Ally (`asus`), MSI Claw / EC (`msi_ec`, `msi_wmi`), Steam Deck (`steamdeck`)

> If your handheld isn't listed yet, contributions adding YAML profiles under `py_modules/fan_config/ec/` or `py_modules/fan_config/hwmon/` are welcome.

## Installation

### Option 1: One-Line Installer (Recommended)

Run in Desktop Mode terminal to install or update to the latest release:

```bash
curl -fsSL https://raw.githubusercontent.com/cajuncanuck/WM3FanControl/main/install.sh | bash
```

### Option 2: Install via Decky Loader UI

1. Download `WM3FanControl.zip` from the [Releases](https://github.com/cajuncanuck/WM3FanControl/releases/latest) page.
2. In Gaming Mode, open **Decky Settings → Developer** and enable **Developer Mode** (if not already enabled).
3. Select **Install Plugin from ZIP** and choose the downloaded `WM3FanControl.zip`.

### Option 3: Manual Terminal Install

Download `WM3FanControl.tar.gz` from the [Releases](https://github.com/cajuncanuck/WM3FanControl/releases/latest) page, then run:

```bash
sudo rm -rf ~/homebrew/plugins/WM3FanControl
sudo tar --no-same-owner -xzf ~/Downloads/WM3FanControl.tar.gz -C ~/homebrew/plugins/
sudo chown -R root:root ~/homebrew/plugins/WM3FanControl
sudo systemctl restart plugin_loader.service
```

## Usage

Open the Quick Access Menu (`...`) in Gaming Mode and select **WM3FanControl**:

1. **Enable Fan Control**: Master switch for the plugin. Turning this **Off** immediately hands all fans back to hardware **Auto** control.
2. **Select a Fan** *(multi-fan devices)*: Use the fan selector slider (e.g., `Internal` / `External`) to configure each fan independently.
3. **Create a Profile**: Open the profile dropdown and choose **Create Fan Profile**:
   - **Profile Name**: Give the profile a name (e.g., `Quiet`, `Balanced`, `Turbo`).
   - **Fan Mode**: Choose **Auto**, **Fixed**, or **Curve**.
   - **Curve Editor**:
     - **Touch/Mouse**: Tap empty grid space to add a point, drag a point to move it, or tap an existing point to remove it.
     - **Gamepad**: Use `+` (Add), `←` / `→` (Select point), and the Trash button (Delete), then adjust **Temperature (°C)** and **Fan Speed (%)** with the sliders.
   - Click **Create** (or **Save** when editing). Newly created profiles are automatically assigned to the selected fan.
4. **Switch, Edit, or Delete Profiles**: Select any saved profile in the dropdown to **Use**, **Unassign (Auto)**, **Edit** (including renaming), or **Delete** it.
5. **Per-Game Profiles**: While a game is running, toggle **Per-Game Profile** on to assign custom fan profiles specifically for that game. Exiting the game automatically returns to your **Global** profile.

## Troubleshooting

- **Check plugin logs**:
  - File log: `~/homebrew/logs/WM3FanControl/WM3FanControl_py.log`
  - Systemd journal: `journalctl -u plugin_loader.service -n 100 --no-pager` and `journalctl -t wm3fancontrol -n 100 --no-pager`
- **No supported fan detected**: Check the **Device** name shown in the plugin's **Info** section and verify a matching YAML profile exists in `py_modules/fan_config/`.
- **Uninstall**: Remove WM3FanControl from Decky's installed plugins list in Gaming Mode, or run:
  ```bash
  sudo rm -rf ~/homebrew/plugins/WM3FanControl
  sudo systemctl restart plugin_loader.service
  ```

## Building from Source

For developers and contributors:

```bash
git clone https://github.com/cajuncanuck/WM3FanControl.git
cd WM3FanControl
pnpm install
pnpm run typecheck
pnpm run build
python3 -m unittest discover -s tests -v
```

## Credits & License

Hardware EC/hwmon fan drivers and device profiles are derived from [`mengmeet/PowerControl`](https://github.com/mengmeet/PowerControl) and community contributors.

Licensed under the **BSD-3-Clause** license. See [LICENSE](LICENSE) for details.
