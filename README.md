# WM3FanControl

A lightweight, Decky Loader v4-compatible plugin dedicated exclusively to **fan control and fan curve profiles**—with zero TDP, CPU, GPU, or Steam QAM patching bloat.

Built around the EC & hwmon fan drivers from `PowerControl` (including dual-fan `Internal` + `External` EC support for the GPD WIN Max 3 `G1638-01`, GPD Win 5, and other supported handhelds).

## Features
- **Decky Loader v4 native**: Built against `@decky/ui@^5.0.4` and `@decky/api@^1.2.0` with no Webpack/QAM monkey-patching.
- **Backend fan control loop**: Runs a 1-second `asyncio` loop in Python with 3% PWM hysteresis so fan curves keep running reliably even if SteamUI restarts, and cleanly restores hardware **Auto** mode on disable or plugin unload.
- **Named Fan Profiles**: Create, edit, rename, and delete reusable **Auto**, **Fixed %**, or **Custom Curve** profiles with an interactive touch/gamepad curve editor.
- **Multi-fan support**: Independently assign profiles per fan (e.g., `Internal` and `External` on GPD WIN Max 3 `G1638-01`).
- **Per-game profiles**: Toggle per-game fan profile overrides while in a game, or fall back to your Global default.
- **All EC & hwmon handheld profiles preserved**: Includes all YAML configs under `py_modules/fan_config/`.

## Building & Installing

### Option 1: GitHub Actions (Recommended)
1. Push this repository to GitHub (e.g., `https://github.com/cajuncanuck/WM3FanControl`).
2. Tag a release (`git tag v0.1.0 && git push --tags`) or manually trigger **Build & Release** in the Actions tab.
3. Install `WM3FanControl.zip` via Decky Loader's **Install Plugin from ZIP**, or run:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/cajuncanuck/WM3FanControl/main/install.sh | bash
   ```

### Option 2: Build Locally
```bash
pnpm install
pnpm run typecheck
pnpm run build

sudo rm -rf ~/homebrew/plugins/WM3FanControl
sudo mkdir -p ~/homebrew/plugins/WM3FanControl
sudo cp -r dist py_modules main.py plugin.json package.json LICENSE README.md ~/homebrew/plugins/WM3FanControl/
sudo systemctl restart plugin_loader.service
```

## License
BSD-3-Clause (see [LICENSE](LICENSE)).
