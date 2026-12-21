import asyncio
import copy
from typing import Any, Dict, List, Optional, Tuple

from conf_manager import confManager
from config import PRODUCT_NAME, logger
from fan import fanManager

DEFAULT_APP_ID = "0"
HYSTERESIS_PERCENT = 3.0
POLL_INTERVAL_SECONDS = 1.0


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def normalize_curve_points(points: List[Dict[str, Any]]) -> List[Dict[str, float]]:
    cleaned: List[Dict[str, float]] = []
    for pt in points or []:
        try:
            temp = _clamp(float(pt.get("temp", 0)), 0.0, 100.0)
            speed = _clamp(float(pt.get("speed", 0)), 0.0, 100.0)
            cleaned.append({"temp": round(temp, 1), "speed": round(speed, 1)})
        except (TypeError, ValueError):
            continue
    cleaned.sort(key=lambda p: (p["temp"], p["speed"]))
    return cleaned


def normalize_profile(profile: Dict[str, Any]) -> Dict[str, Any]:
    mode = str(profile.get("mode", "auto")).lower()
    if mode not in ("auto", "fixed", "curve"):
        mode = "auto"
    try:
        fix_speed = int(round(_clamp(float(profile.get("fix_speed", 50)), 0.0, 100.0)))
    except (TypeError, ValueError):
        fix_speed = 50
    curve_points = normalize_curve_points(profile.get("curve_points", []))
    return {
        "mode": mode,
        "fix_speed": fix_speed,
        "curve_points": curve_points,
    }


def evaluate_curve(points: List[Dict[str, float]], temp_c: float) -> float:
    t = _clamp(float(temp_c), 0.0, 100.0)
    sorted_pts = normalize_curve_points(points)
    anchors: List[Tuple[float, float]] = [(0.0, 0.0)]
    for pt in sorted_pts:
        anchors.append((pt["temp"], pt["speed"]))
    anchors.append((100.0, 100.0))

    for idx in range(len(anchors) - 1):
        t0, s0 = anchors[idx]
        t1, s1 = anchors[idx + 1]
        if t0 <= t <= t1:
            if t1 == t0:
                return _clamp(s1, 0.0, 100.0)
            ratio = (t - t0) / (t1 - t0)
            return _clamp(s0 + ratio * (s1 - s0), 0.0, 100.0)

    return _clamp(anchors[-1][1], 0.0, 100.0)


class FanController:
    def __init__(self):
        self._task: Optional[asyncio.Task] = None
        self._running = False

        self.active_app_id: str = DEFAULT_APP_ID
        self.active_app_name: str = "Default"

        self.fan_configs: List[Dict[str, Any]] = fanManager.get_fanConfigList()
        self.fan_count: int = len(self.fan_configs)

        self.settings: Dict[str, Any] = self._load_settings()

        # Per-fan runtime state
        self._last_applied_percent: List[Optional[float]] = [None] * self.fan_count
        self._in_auto_mode: List[Optional[bool]] = [None] * self.fan_count
        self._live_status: List[Dict[str, Any]] = [
            {
                "index": i,
                "name": cfg.get("fan_name", f"Fan {i + 1}"),
                "rpm": 0,
                "rpm_percent": 0.0,
                "temp_c": 0.0,
                "target_percent": None,
                "mode": "auto",
                "profile_name": None,
            }
            for i, cfg in enumerate(self.fan_configs)
        ]

    def _default_settings(self) -> Dict[str, Any]:
        return {
            "enabled": True,
            "profiles": {},
            "app_configs": {
                DEFAULT_APP_ID: {
                    "per_app": False,
                    "fan_profiles": {},
                }
            },
        }

    def _load_settings(self) -> Dict[str, Any]:
        raw = confManager.getSettings()
        if not isinstance(raw, dict):
            raw = {}

        data = self._default_settings()
        if isinstance(raw.get("enabled"), bool):
            data["enabled"] = raw["enabled"]

        if isinstance(raw.get("profiles"), dict):
            for name, prof in raw["profiles"].items():
                if isinstance(name, str) and name.strip() and isinstance(prof, dict):
                    data["profiles"][name.strip()] = normalize_profile(prof)

        if isinstance(raw.get("app_configs"), dict):
            for app_id, cfg in raw["app_configs"].items():
                if not isinstance(app_id, str) or not isinstance(cfg, dict):
                    continue
                per_app = bool(cfg.get("per_app", False)) if app_id != DEFAULT_APP_ID else False
                fan_map: Dict[str, Optional[str]] = {}
                raw_map = cfg.get("fan_profiles", {})
                if isinstance(raw_map, dict):
                    for k, v in raw_map.items():
                        if isinstance(v, str) and v in data["profiles"]:
                            fan_map[str(k)] = v
                        else:
                            fan_map[str(k)] = None
                data["app_configs"][app_id] = {
                    "per_app": per_app,
                    "fan_profiles": fan_map,
                }

        data["app_configs"].setdefault(
            DEFAULT_APP_ID, {"per_app": False, "fan_profiles": {}}
        )
        return data

    def _persist_settings(self):
        confManager.setSettings(self.settings)

    def _is_per_app_active(self, app_id: str) -> bool:
        if app_id == DEFAULT_APP_ID:
            return False
        return bool(self.settings["app_configs"].get(app_id, {}).get("per_app", False))

    def _effective_app_id(self, app_id: Optional[str] = None) -> str:
        target = app_id if app_id is not None else self.active_app_id
        if self._is_per_app_active(target):
            return target
        return DEFAULT_APP_ID

    def _get_assigned_profile_name(self, fan_index: int, app_id: Optional[str] = None) -> Optional[str]:
        eff_id = self._effective_app_id(app_id)
        cfg = self.settings["app_configs"].get(eff_id, {})
        name = cfg.get("fan_profiles", {}).get(str(fan_index))
        if isinstance(name, str) and name in self.settings["profiles"]:
            return name
        return None

    def _get_effective_profile(self, fan_index: int) -> Tuple[Optional[str], Optional[Dict[str, Any]]]:
        if not self.settings.get("enabled", True):
            return None, None
        name = self._get_assigned_profile_name(fan_index)
        if name is None:
            return None, None
        return name, self.settings["profiles"].get(name)

    def _read_fan_telemetry(self, index: int) -> Tuple[int, float, float]:
        rpm = 0
        temp_c = 0.0
        try:
            raw_rpm = fanManager.get_fanRPM(index)
            rpm = int(raw_rpm) if raw_rpm and raw_rpm > 0 else 0
        except Exception as e:
            logger.error(f"Failed reading RPM for fan {index}: {e}")

        try:
            raw_temp = fanManager.get_fanTemp(index)
            temp_c = round(raw_temp / 1000.0, 1) if raw_temp and raw_temp > 0 else 0.0
        except Exception as e:
            logger.error(f"Failed reading temp for fan {index}: {e}")

        max_rpm = self.fan_configs[index].get("fan_max_rpm") or 5000
        rpm_percent = round(_clamp((rpm / max_rpm) * 100.0, 0.0, 100.0), 1)
        return rpm, rpm_percent, temp_c

    def _apply_fan(self, index: int, force: bool = False):
        if index < 0 or index >= self.fan_count:
            return

        rpm, rpm_percent, temp_c = self._read_fan_telemetry(index)
        profile_name, profile = self._get_effective_profile(index)
        hwmon_mode = self.fan_configs[index].get("fan_hwmon_mode", 0)

        mode = profile["mode"] if profile else "auto"
        target_percent: Optional[float] = None

        if profile is None or mode == "auto":
            if force or self._in_auto_mode[index] is not True:
                fanManager.set_fanAuto(index, True)
                self._in_auto_mode[index] = True
                self._last_applied_percent[index] = None
        elif hwmon_mode == 2:
            # Hardware multi-point curve mode (e.g., ASUS hwmon_mode == 2)
            pts = profile.get("curve_points", [])
            target_percent = round(evaluate_curve(pts, temp_c), 1)
            if force or self._in_auto_mode[index] is not False:
                temp_list = [int(round(p["temp"])) for p in pts]
                pwm_list = [int(round(p["speed"])) for p in pts]
                if temp_list and pwm_list:
                    fanManager.set_fanCurve(index, temp_list, pwm_list)
                    self._in_auto_mode[index] = False
        else:
            if mode == "fixed":
                target_percent = float(profile.get("fix_speed", 50))
            else:
                target_percent = round(
                    evaluate_curve(profile.get("curve_points", []), temp_c), 1
                )

            last_pct = self._last_applied_percent[index]
            needs_write = (
                force
                or self._in_auto_mode[index] is not False
                or last_pct is None
                or abs(target_percent - last_pct) >= HYSTERESIS_PERCENT
            )
            if needs_write:
                if self._in_auto_mode[index] is not False:
                    fanManager.set_fanAuto(index, False)
                fanManager.set_fanPercent(index, int(round(target_percent)))
                self._in_auto_mode[index] = False
                self._last_applied_percent[index] = target_percent

        self._live_status[index] = {
            "index": index,
            "name": self.fan_configs[index].get("fan_name", f"Fan {index + 1}"),
            "rpm": rpm,
            "rpm_percent": rpm_percent,
            "temp_c": temp_c,
            "target_percent": target_percent,
            "mode": mode,
            "profile_name": profile_name,
        }

    def apply_all(self, force: bool = False):
        for i in range(self.fan_count):
            try:
                self._apply_fan(i, force=force)
            except Exception as e:
                logger.error(f"Error applying fan {i}: {e}", exc_info=True)

    def restore_all_auto(self):
        for i in range(self.fan_count):
            try:
                fanManager.set_fanAuto(i, True)
                self._in_auto_mode[i] = True
                self._last_applied_percent[i] = None
            except Exception as e:
                logger.error(f"Error restoring fan {i} to auto: {e}", exc_info=True)

    async def _loop(self):
        logger.info(
            f"WM3FanControl loop started ({self.fan_count} fan(s) on {PRODUCT_NAME})"
        )
        self.apply_all(force=True)
        while self._running:
            await asyncio.sleep(POLL_INTERVAL_SECONDS)
            if not self._running:
                break
            self.apply_all(force=False)

    def start(self):
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self):
        self._running = False
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        self.restore_all_auto()
        logger.info("WM3FanControl loop stopped and fans restored to auto")

    # ---- Public RPC helpers ----

    def get_state(self) -> Dict[str, Any]:
        eff_id = self._effective_app_id()
        assigned = {
            str(i): self._get_assigned_profile_name(i)
            for i in range(self.fan_count)
        }
        return {
            "enabled": self.settings["enabled"],
            "product_name": PRODUCT_NAME,
            "active_app_id": self.active_app_id,
            "active_app_name": self.active_app_name,
            "per_app_enabled": self._is_per_app_active(self.active_app_id),
            "effective_app_id": eff_id,
            "fans": self.fan_configs,
            "profiles": copy.deepcopy(self.settings["profiles"]),
            "assigned_profiles": assigned,
            "live": copy.deepcopy(self._live_status),
        }

    def get_live_status(self) -> List[Dict[str, Any]]:
        return copy.deepcopy(self._live_status)

    def set_enabled(self, enabled: bool) -> Dict[str, Any]:
        self.settings["enabled"] = bool(enabled)
        self._persist_settings()
        if not self.settings["enabled"]:
            self.restore_all_auto()
        self.apply_all(force=True)
        return self.get_state()

    def set_active_app(self, app_id: str, app_name: str = "") -> Dict[str, Any]:
        normalized_id = str(app_id).strip() if app_id else DEFAULT_APP_ID
        if not normalized_id:
            normalized_id = DEFAULT_APP_ID
        normalized_name = (
            app_name.strip()
            if isinstance(app_name, str) and app_name.strip()
            else ("Default" if normalized_id == DEFAULT_APP_ID else f"App {normalized_id}")
        )
        changed = normalized_id != self.active_app_id
        self.active_app_id = normalized_id
        self.active_app_name = normalized_name
        if changed:
            logger.info(
                f"Active app changed to {self.active_app_id} ({self.active_app_name})"
            )
            self.apply_all(force=True)
        return self.get_state()

    def set_per_app_enabled(self, enabled: bool) -> Dict[str, Any]:
        if self.active_app_id == DEFAULT_APP_ID:
            return self.get_state()
        app_id = self.active_app_id
        if enabled:
            existing = self.settings["app_configs"].get(app_id)
            if existing is None:
                default_map = copy.deepcopy(
                    self.settings["app_configs"][DEFAULT_APP_ID]["fan_profiles"]
                )
                self.settings["app_configs"][app_id] = {
                    "per_app": True,
                    "fan_profiles": default_map,
                }
            else:
                existing["per_app"] = True
        else:
            if app_id in self.settings["app_configs"]:
                self.settings["app_configs"][app_id]["per_app"] = False

        self._persist_settings()
        self.apply_all(force=True)
        return self.get_state()

    def assign_fan_profile(
        self, fan_index: int, profile_name: Optional[str]
    ) -> Dict[str, Any]:
        if fan_index < 0 or fan_index >= self.fan_count:
            return self.get_state()
        if profile_name is not None and profile_name not in self.settings["profiles"]:
            return self.get_state()

        eff_id = self._effective_app_id()
        self.settings["app_configs"].setdefault(
            eff_id, {"per_app": eff_id != DEFAULT_APP_ID, "fan_profiles": {}}
        )
        self.settings["app_configs"][eff_id]["fan_profiles"][str(fan_index)] = profile_name
        self._persist_settings()
        self._apply_fan(fan_index, force=True)
        return self.get_state()

    def save_profile(
        self,
        old_name: Optional[str],
        new_name: str,
        profile_data: Dict[str, Any],
    ) -> Dict[str, Any]:
        clean_new = (new_name or "").strip()
        clean_old = (old_name or "").strip() or None

        if not clean_new:
            return {"ok": False, "error": "Profile name cannot be empty.", "state": self.get_state()}

        if clean_old != clean_new and clean_new in self.settings["profiles"]:
            return {
                "ok": False,
                "error": f"Profile '{clean_new}' already exists.",
                "state": self.get_state(),
            }

        normalized = normalize_profile(profile_data)
        self.settings["profiles"][clean_new] = normalized

        if clean_old and clean_old != clean_new:
            self.settings["profiles"].pop(clean_old, None)
            for cfg in self.settings["app_configs"].values():
                fan_map = cfg.get("fan_profiles", {})
                for k, v in list(fan_map.items()):
                    if v == clean_old:
                        fan_map[k] = clean_new

        self._persist_settings()
        self.apply_all(force=True)
        return {"ok": True, "state": self.get_state()}

    def delete_profile(self, name: str) -> Dict[str, Any]:
        clean_name = (name or "").strip()
        if clean_name in self.settings["profiles"]:
            self.settings["profiles"].pop(clean_name, None)
            for cfg in self.settings["app_configs"].values():
                fan_map = cfg.get("fan_profiles", {})
                for k, v in list(fan_map.items()):
                    if v == clean_name:
                        fan_map[k] = None
            self._persist_settings()
            self.apply_all(force=True)
        return self.get_state()


fanController = FanController()
