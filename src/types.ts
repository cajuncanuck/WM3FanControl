export type FanMode = "auto" | "fixed" | "curve";

export interface CurvePoint {
  temp: number;
  speed: number;
}

export interface FanProfile {
  mode: FanMode;
  fix_speed: number;
  curve_points: CurvePoint[];
}

export interface DefaultCurvePoint {
  temp_value: number;
  pwm_value: number;
}

export interface FanHardwareConfig {
  fan_name: string;
  fan_max_rpm: number;
  fan_hwmon_mode: number;
  fan_default_curve: DefaultCurvePoint[];
  fan_pwm_write_max: number;
}

export interface FanLiveStatus {
  index: number;
  name: string;
  rpm: number;
  rpm_percent: number;
  temp_c: number;
  target_percent: number | null;
  mode: FanMode;
  profile_name: string | null;
}

export interface PluginState {
  enabled: boolean;
  product_name: string;
  active_app_id: string;
  active_app_name: string;
  per_app_enabled: boolean;
  effective_app_id: string;
  fans: FanHardwareConfig[];
  profiles: Record<string, FanProfile>;
  assigned_profiles: Record<string, string | null>;
  live: FanLiveStatus[];
}

export interface SaveProfileResult {
  ok: boolean;
  error?: string;
  state: PluginState;
}
