import importlib
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import MagicMock

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PY_MODULES = PROJECT_ROOT / "py_modules"


class FakeSettingsManager:
    def __init__(self, *args, **kwargs):
        self.store = {}

    def getSetting(self, key):
        return self.store.get(key)

    def setSetting(self, key, value):
        self.store[key] = value


class FakeFanManager:
    def __init__(self):
        self.auto_calls = []
        self.percent_calls = []
        self.curve_calls = []
        self.rpm = [2500, 1800]
        self.temp_mc = [60000, 60000]

    def get_fanConfigList(self):
        return [
            {
                "fan_name": "Internal",
                "fan_max_rpm": 6500,
                "fan_hwmon_mode": 0,
                "fan_default_curve": [],
                "fan_pwm_write_max": 244,
            },
            {
                "fan_name": "External",
                "fan_max_rpm": 6500,
                "fan_hwmon_mode": 0,
                "fan_default_curve": [],
                "fan_pwm_write_max": 244,
            },
        ]

    def get_fanRPM(self, index):
        return self.rpm[index]

    def get_fanTemp(self, index):
        return self.temp_mc[index]

    def set_fanAuto(self, index, value):
        self.auto_calls.append((index, value))
        return True

    def set_fanPercent(self, index, value):
        self.percent_calls.append((index, value))
        return True

    def set_fanCurve(self, index, temps, pwms):
        self.curve_calls.append((index, temps, pwms))
        return True


def _load_controller_module():
    if str(PY_MODULES) not in sys.path:
        sys.path.insert(0, str(PY_MODULES))

    fake_decky = types.ModuleType("decky")
    fake_decky.DECKY_PLUGIN_DIR = str(PROJECT_ROOT)
    fake_decky.DECKY_PLUGIN_SETTINGS_DIR = "/tmp"
    fake_decky.logger = MagicMock()
    sys.modules["decky"] = fake_decky

    fake_settings_mod = types.ModuleType("settings")
    fake_settings_mod.SettingsManager = FakeSettingsManager
    sys.modules["settings"] = fake_settings_mod

    fake_conf_mod = types.ModuleType("conf_manager")
    fake_conf = FakeSettingsManager()
    conf_obj = types.SimpleNamespace(
        getSettings=lambda: fake_conf.getSetting("WM3FanControl") or {},
        setSettings=lambda val: fake_conf.setSetting("WM3FanControl", val) or True,
    )
    fake_conf_mod.confManager = conf_obj
    sys.modules["conf_manager"] = fake_conf_mod

    fake_config_mod = types.ModuleType("config")
    fake_config_mod.PRODUCT_NAME = "G1638-01"
    fake_config_mod.logger = MagicMock()
    sys.modules["config"] = fake_config_mod

    fake_fan_mod = types.ModuleType("fan")
    fake_fan_mgr = FakeFanManager()
    fake_fan_mod.fanManager = fake_fan_mgr
    sys.modules["fan"] = fake_fan_mod

    sys.modules.pop("fan_controller", None)
    mod = importlib.import_module("fan_controller")
    return mod, fake_fan_mgr


class FanControllerTests(unittest.TestCase):
    def setUp(self):
        self.mod, self.fake_fan = _load_controller_module()
        self.ctrl = self.mod.FanController()

    def test_evaluate_curve_interpolation(self):
        pts = [{"temp": 40, "speed": 20}, {"temp": 80, "speed": 80}]
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 0), 0.0)
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 20), 10.0)
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 40), 20.0)
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 60), 50.0)
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 80), 80.0)
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 90), 90.0)
        self.assertAlmostEqual(self.mod.evaluate_curve(pts, 100), 100.0)

    def test_profile_crud_rename_and_dual_fan_assignment(self):
        res = self.ctrl.save_profile(
            None,
            "Quiet",
            {"mode": "curve", "fix_speed": 40, "curve_points": [{"temp": 50, "speed": 30}, {"temp": 70, "speed": 70}]},
        )
        self.assertTrue(res["ok"])
        self.ctrl.assign_fan_profile(0, "Quiet")
        self.ctrl.assign_fan_profile(1, "Quiet")
        # At 60C, midpoint between (50,30) and (70,70) is 50%
        self.assertIn((0, 50), self.fake_fan.percent_calls)
        self.assertIn((1, 50), self.fake_fan.percent_calls)

        # Rename preserves assignments
        rename = self.ctrl.save_profile(
            "Quiet",
            "Balanced",
            {"mode": "fixed", "fix_speed": 65, "curve_points": []},
        )
        self.assertTrue(rename["ok"])
        state = rename["state"]
        self.assertEqual(state["assigned_profiles"]["0"], "Balanced")
        self.assertEqual(state["assigned_profiles"]["1"], "Balanced")
        self.assertIn((0, 65), self.fake_fan.percent_calls)

        # Deleting restores hardware auto
        self.fake_fan.auto_calls.clear()
        state = self.ctrl.delete_profile("Balanced")
        self.assertIsNone(state["assigned_profiles"]["0"])
        self.assertIn((0, True), self.fake_fan.auto_calls)
        self.assertIn((1, True), self.fake_fan.auto_calls)

    def test_per_game_override_and_disable_restores_auto(self):
        self.ctrl.save_profile(None, "GlobalCurve", {"mode": "fixed", "fix_speed": 40, "curve_points": []})
        self.ctrl.save_profile(None, "GameTurbo", {"mode": "fixed", "fix_speed": 90, "curve_points": []})
        self.ctrl.assign_fan_profile(0, "GlobalCurve")

        # Launch game without per-app override -> keeps GlobalCurve
        state = self.ctrl.set_active_app("12345", "Test Game")
        self.assertFalse(state["per_app_enabled"])
        self.assertEqual(state["assigned_profiles"]["0"], "GlobalCurve")

        # Enable per-app override and assign GameTurbo
        self.ctrl.set_per_app_enabled(True)
        state = self.ctrl.assign_fan_profile(0, "GameTurbo")
        self.assertEqual(state["assigned_profiles"]["0"], "GameTurbo")
        self.assertEqual(self.fake_fan.percent_calls[-1], (0, 90))

        # Exit game -> returns to GlobalCurve
        state = self.ctrl.set_active_app("0", "Default")
        self.assertEqual(state["assigned_profiles"]["0"], "GlobalCurve")
        self.assertEqual(self.fake_fan.percent_calls[-1], (0, 40))

        # Disable plugin -> restores auto on all fans
        self.fake_fan.auto_calls.clear()
        self.ctrl.set_enabled(False)
        self.assertIn((0, True), self.fake_fan.auto_calls)
        self.assertIn((1, True), self.fake_fan.auto_calls)


if __name__ == "__main__":
    unittest.main()
