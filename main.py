import json
import os
import sys
from typing import Any, Dict, List, Optional

import decky

sys.path.insert(0, f"{decky.DECKY_PLUGIN_DIR}/py_modules")

from config import logger
from fan_controller import fanController


class Plugin:
    async def _main(self):
        logger.info("Starting WM3FanControl")
        fanController.start()

    async def _unload(self):
        logger.info("Unloading WM3FanControl")
        await fanController.stop()

    async def _migration(self):
        logger.info("WM3FanControl migration complete")

    async def get_version(self) -> str:
        try:
            pkg_path = os.path.join(decky.DECKY_PLUGIN_DIR, "package.json")
            with open(pkg_path, "r") as f:
                return str(json.load(f).get("version", "0.1.0"))
        except Exception:
            return "0.1.0"

    async def get_state(self) -> Dict[str, Any]:
        return fanController.get_state()

    async def get_live_status(self) -> List[Dict[str, Any]]:
        return fanController.get_live_status()

    async def set_enabled(self, enabled: bool) -> Dict[str, Any]:
        return fanController.set_enabled(enabled)

    async def set_active_app(
        self, app_id: str, app_name: str = ""
    ) -> Dict[str, Any]:
        return fanController.set_active_app(app_id, app_name)

    async def set_per_app_enabled(self, enabled: bool) -> Dict[str, Any]:
        return fanController.set_per_app_enabled(enabled)

    async def assign_fan_profile(
        self, fan_index: int, profile_name: Optional[str]
    ) -> Dict[str, Any]:
        return fanController.assign_fan_profile(fan_index, profile_name)

    async def save_profile(
        self,
        old_name: Optional[str],
        new_name: str,
        profile_data: Dict[str, Any],
    ) -> Dict[str, Any]:
        return fanController.save_profile(old_name, new_name, profile_data)

    async def delete_profile(self, name: str) -> Dict[str, Any]:
        return fanController.delete_profile(name)
