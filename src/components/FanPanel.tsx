import {
  DropdownItem,
  DropdownOption,
  Field,
  PanelSection,
  PanelSectionRow,
  Router,
  showModal,
  SliderField,
  SteamSpinner,
  ToggleField,
} from "@decky/ui";
import { FC, useCallback, useEffect, useMemo, useState } from "react";
import { FiPlusCircle } from "react-icons/fi";
import {
  assignFanProfile,
  deleteProfile,
  getLiveStatus,
  getState,
  getVersion,
  setActiveApp,
  setEnabled,
  setPerAppEnabled,
} from "../backend";
import { CurvePoint, FanHardwareConfig, PluginState } from "../types";
import { FanDisplay } from "./FanDisplay";
import { FanProfileModal } from "./FanProfileModal";

type ProfileAction =
  | { kind: "auto" }
  | { kind: "create" }
  | { kind: "use"; name: string }
  | { kind: "clear"; name: string }
  | { kind: "edit"; name: string }
  | { kind: "delete"; name: string };

function getDefaultCurvePoints(fan: FanHardwareConfig): CurvePoint[] {
  if (!fan.fan_default_curve?.length) return [];
  const maxWrite = fan.fan_pwm_write_max || 100;
  return fan.fan_default_curve.map((pt) => ({
    temp: Math.round(pt.temp_value),
    speed: Math.round((pt.pwm_value / maxWrite) * 100),
  }));
}

export const FanPanel: FC = () => {
  const [state, setState] = useState<PluginState | null>(null);
  const [version, setVersion] = useState<string>("");
  const [selectedFanIndex, setSelectedFanIndex] = useState<number>(0);
  const [error, setError] = useState<string>("");

  const refreshState = useCallback(async () => {
    try {
      let next: PluginState;
      try {
        const runningApp = Router.MainRunningApp;
        const appId = runningApp?.appid ? String(runningApp.appid) : "0";
        const appName = runningApp?.display_name
          ? String(runningApp.display_name)
          : "Default";
        next = await setActiveApp(appId, appName);
      } catch {
        next = await getState();
      }
      setState(next);
      setError("");
    } catch (err) {
      setError(`Failed to load fan state: ${String(err)}`);
    }
  }, []);

  useEffect(() => {
    refreshState();
    getVersion()
      .then((v) => setVersion(v))
      .catch(() => {});

    const interval = window.setInterval(async () => {
      try {
        const live = await getLiveStatus();
        setState((prev) => (prev ? { ...prev, live } : prev));
      } catch {
        // Ignore transient polling failures
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [refreshState]);

  const fanIndex = useMemo(() => {
    if (!state || state.fans.length === 0) return 0;
    return Math.min(selectedFanIndex, state.fans.length - 1);
  }, [state, selectedFanIndex]);

  if (error) {
    return (
      <PanelSection title="WM3 Fan Control">
        <PanelSectionRow>
          <div style={{ color: "#ff6b6b" }}>{error}</div>
        </PanelSectionRow>
      </PanelSection>
    );
  }

  if (!state) {
    return (
      <PanelSection title="WM3 Fan Control">
        <PanelSectionRow>
          <SteamSpinner />
        </PanelSectionRow>
      </PanelSection>
    );
  }

  const currentFan = state.fans[fanIndex];
  const currentLive = state.live[fanIndex];
  const assignedName = state.assigned_profiles[String(fanIndex)] ?? null;
  const activeProfile =
    assignedName && state.profiles[assignedName]
      ? state.profiles[assignedName]
      : null;

  const isMultiDiff = currentFan?.fan_hwmon_mode === 2;
  const isInGame = state.active_app_id !== "0";

  const profileOptions: DropdownOption[] = Object.entries(state.profiles)
    .filter(([, prof]) => (isMultiDiff ? prof.mode !== "fixed" : true))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name]) => {
      const isSelected = name === assignedName;
      return {
        label: name,
        options: [
          isSelected
            ? { label: "Unassign (Auto)", data: { kind: "clear", name } as ProfileAction }
            : { label: "Use", data: { kind: "use", name } as ProfileAction },
          { label: "Edit", data: { kind: "edit", name } as ProfileAction },
          { label: "Delete", data: { kind: "delete", name } as ProfileAction },
        ],
      };
    });

  const dropdownOptions: DropdownOption[] = [
    { label: "Auto (Hardware Default)", data: { kind: "auto" } as ProfileAction },
    ...profileOptions,
    {
      data: { kind: "create" } as ProfileAction,
      label: (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "start",
            gap: "0.75em",
          }}
        >
          <FiPlusCircle />
          <span>Create Fan Profile</span>
        </div>
      ),
    },
  ];

  const handleProfileDropdown = async (option: DropdownOption) => {
    const action = option.data as ProfileAction | undefined;
    if (!action) return;

    if (action.kind === "auto" || action.kind === "clear") {
      const next = await assignFanProfile(fanIndex, null);
      setState(next);
      return;
    }

    if (action.kind === "use") {
      const next = await assignFanProfile(fanIndex, action.name);
      setState(next);
      return;
    }

    if (action.kind === "delete") {
      const next = await deleteProfile(action.name);
      setState(next);
      return;
    }

    if (action.kind === "create") {
      showModal(
        <FanProfileModal
          fixedCountMode={isMultiDiff}
          defaultCurvePoints={
            currentFan ? getDefaultCurvePoints(currentFan) : undefined
          }
          onSaved={async (_savedState, savedName) => {
            const next = await assignFanProfile(fanIndex, savedName);
            setState(next);
          }}
        />
      );
      return;
    }

    if (action.kind === "edit") {
      const existing = state.profiles[action.name];
      if (!existing) return;
      showModal(
        <FanProfileModal
          initialName={action.name}
          initialProfile={existing}
          fixedCountMode={isMultiDiff}
          defaultCurvePoints={
            currentFan ? getDefaultCurvePoints(currentFan) : undefined
          }
          onSaved={(savedState) => {
            setState(savedState);
          }}
        />
      );
    }
  };

  const fanNotchLabels = state.fans.map((fan, idx) => ({
    notchIndex: idx,
    label: fan.fan_name,
    value: idx,
  }));

  return (
    <>
      <PanelSection title="General">
        <PanelSectionRow>
          <ToggleField
            label="Enable Fan Control"
            description="Restores hardware Auto mode when disabled"
            checked={state.enabled}
            onChange={async (val) => {
              const next = await setEnabled(val);
              setState(next);
            }}
          />
        </PanelSectionRow>

        {isInGame && (
          <PanelSectionRow>
            <ToggleField
              label="Per-Game Profile"
              description={`Use custom fan profiles for ${state.active_app_name}`}
              checked={state.per_app_enabled}
              onChange={async (val) => {
                const next = await setPerAppEnabled(val);
                setState(next);
              }}
            />
          </PanelSectionRow>
        )}
      </PanelSection>

      {state.fans.length === 0 ? (
        <PanelSection title="Fans">
          <PanelSectionRow>
            <Field label="Status">
              No supported fan profile for {state.product_name || "this device"}
            </Field>
          </PanelSectionRow>
        </PanelSection>
      ) : (
        state.enabled && (
          <PanelSection
            title={
              state.per_app_enabled && isInGame
                ? `Fans — ${state.active_app_name}`
                : "Fans — Global"
            }
          >
            {state.fans.length > 1 && (
              <PanelSectionRow>
                <SliderField
                  value={fanIndex}
                  min={0}
                  max={state.fans.length - 1}
                  step={1}
                  notchCount={state.fans.length}
                  notchLabels={fanNotchLabels}
                  onChange={(val: number) => setSelectedFanIndex(val)}
                />
              </PanelSectionRow>
            )}

            <PanelSectionRow>
              <DropdownItem
                rgOptions={dropdownOptions}
                strDefaultLabel={assignedName ?? "Auto (Hardware Default)"}
                selectedOption={assignedName ?? undefined}
                bottomSeparator="none"
                onChange={handleProfileDropdown}
              />
            </PanelSectionRow>

            <FanDisplay profile={activeProfile} live={currentLive} />

            <PanelSectionRow>
              <Field focusable={true} label="Fan Speed">
                {`${currentLive?.rpm ?? 0} RPM`}
              </Field>
            </PanelSectionRow>

            {currentLive && currentLive.temp_c > 0 && (
              <PanelSectionRow>
                <Field focusable={true} label="Sensor Temp">
                  {`${Math.trunc(currentLive.temp_c)} °C`}
                </Field>
              </PanelSectionRow>
            )}
          </PanelSection>
        )
      )}

      <PanelSection title="Info">
        <PanelSectionRow>
          <Field label="Device">{state.product_name || "Unknown"}</Field>
        </PanelSectionRow>
        {version && (
          <PanelSectionRow>
            <Field label="Version">{`v${version}`}</Field>
          </PanelSectionRow>
        )}
      </PanelSection>
    </>
  );
};
