import { callable } from "@decky/api";
import {
  FanLiveStatus,
  FanProfile,
  PluginState,
  SaveProfileResult,
} from "./types";

export const getVersion = callable<[], string>("get_version");
export const getState = callable<[], PluginState>("get_state");
export const getLiveStatus = callable<[], FanLiveStatus[]>("get_live_status");
export const setEnabled = callable<[boolean], PluginState>("set_enabled");
export const setActiveApp = callable<[string, string], PluginState>(
  "set_active_app"
);
export const setPerAppEnabled = callable<[boolean], PluginState>(
  "set_per_app_enabled"
);
export const assignFanProfile = callable<
  [number, string | null],
  PluginState
>("assign_fan_profile");
export const saveProfile = callable<
  [string | null, string, FanProfile],
  SaveProfileResult
>("save_profile");
export const deleteProfile = callable<[string], PluginState>("delete_profile");
