import {
  DialogButton,
  Field,
  Focusable,
  ModalRoot,
  PanelSection,
  SliderField,
  TextField,
} from "@decky/ui";
import { FC, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  FiArrowLeft,
  FiArrowRight,
  FiPlus,
  FiRotateCcw,
  FiTrash2,
} from "react-icons/fi";
import { saveProfile } from "../backend";
import {
  getLabelPosition,
  isPointClose,
  pointToCanvas,
  sortCurvePoints,
  SPEED_MAX,
  TEMP_MAX,
} from "../curveMath";
import {
  CurvePoint,
  FanMode,
  FanProfile,
  PluginState,
} from "../types";
import { FanCanvas } from "./FanCanvas";

const GRID_LINES = 9;
const POINT_HIT_RADIUS = 5;
const GRID_COLOR = "#093455";
const LINE_COLOR = "#1E90FF";
const POINT_COLOR = "#1A9FFF";
const SELECTED_COLOR = "#FF4444";
const TEXT_COLOR = "#FFFFFF";

interface FanProfileModalProps {
  initialName?: string;
  initialProfile?: FanProfile;
  fixedCountMode: boolean;
  defaultCurvePoints?: CurvePoint[];
  onSaved: (state: PluginState, savedName: string) => void;
  closeModal?: () => void;
}

const DEFAULT_CURVE: CurvePoint[] = [
  { temp: 40, speed: 20 },
  { temp: 60, speed: 45 },
  { temp: 75, speed: 75 },
  { temp: 85, speed: 100 },
];

const CurveControlButton: FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}> = ({ label, onClick, disabled, children }) => (
  <DialogButton
    style={{
      height: "32px",
      flex: "1",
      minWidth: 0,
      padding: "8px 10px",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      margin: "0 4px",
    }}
    disabled={disabled}
    onOKActionDescription={label}
    onClick={onClick}
  >
    {children}
  </DialogButton>
);

export const FanProfileModal: FC<FanProfileModalProps> = ({
  initialName,
  initialProfile,
  fixedCountMode,
  defaultCurvePoints,
  onSaved,
  closeModal,
}) => {
  const isEditing = Boolean(initialName && initialProfile);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragIndexRef = useRef<number | null>(null);

  const [profileName, setProfileName] = useState<string>(initialName ?? "");
  const [mode, setMode] = useState<FanMode>(
    initialProfile?.mode ?? "curve"
  );
  const [fixSpeed, setFixSpeed] = useState<number>(
    initialProfile?.fix_speed ?? 50
  );
  const [points, setPoints] = useState<CurvePoint[]>(() => {
    const seed =
      initialProfile?.curve_points?.length
        ? initialProfile.curve_points
        : defaultCurvePoints?.length
        ? defaultCurvePoints
        : DEFAULT_CURVE;
    return sortCurvePoints(seed.map((p) => ({ ...p })));
  });
  const [selectedIndex, setSelectedIndex] = useState<number | null>(() =>
    points.length > 0 ? 0 : null
  );
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);

  const handleInitCanvas = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
  }, []);

  const modeOptions: { label: string; value: FanMode }[] = [
    { label: "Auto", value: "auto" },
    ...(fixedCountMode ? [] : [{ label: "Fixed", value: "fixed" as FanMode }]),
    { label: "Curve", value: "curve" },
  ];

  const notchLabels = modeOptions.map((item, idx) => ({
    notchIndex: idx,
    label: item.label,
    value: idx,
  }));

  const currentModeNotch = Math.max(
    0,
    modeOptions.findIndex((m) => m.value === mode)
  );

  // Redraw canvas whenever mode, fixed speed, points, or selection changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const step = 1 / (GRID_LINES + 1);

    ctx.clearRect(0, 0, width, height);

    // Grid lines
    ctx.beginPath();
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    for (let i = 1; i <= GRID_LINES + 1; i++) {
      ctx.moveTo(step * i * width, 0);
      ctx.lineTo(step * i * width, height);
      ctx.moveTo(0, step * i * height);
      ctx.lineTo(width, step * i * height);
    }
    ctx.stroke();

    // Axis ticks
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = "10px sans-serif";
    for (let i = 1; i <= GRID_LINES + 1; i++) {
      const tempLabel = `${Math.round((TEMP_MAX / (GRID_LINES + 1)) * i)}°C`;
      const speedLabel = `${Math.round((SPEED_MAX / (GRID_LINES + 1)) * i)}%`;
      ctx.textAlign = "right";
      ctx.fillText(tempLabel, step * i * width - 2, height - 2);
      ctx.textAlign = "left";
      ctx.fillText(speedLabel, 2, height - step * i * height + 10);
    }

    if (mode === "fixed") {
      const [ax, ay] = pointToCanvas(
        { temp: TEMP_MAX / 2, speed: fixSpeed },
        width,
        height
      );
      const [tx, ty] = getLabelPosition(ax, ay, width);
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = 2;
      ctx.moveTo(0, ay);
      ctx.lineTo(width, ay);
      ctx.stroke();

      ctx.fillStyle = TEXT_COLOR;
      ctx.textAlign = "left";
      ctx.fillText(`(${Math.trunc(fixSpeed)}%)`, tx, ty);
    } else if (mode === "curve") {
      // Curve polyline
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = 2;
      ctx.moveTo(0, height);
      for (const pt of points) {
        const [x, y] = pointToCanvas(pt, width, height);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, 0);
      ctx.stroke();

      // Control points
      points.forEach((pt, idx) => {
        const [x, y] = pointToCanvas(pt, width, height);
        const [tx, ty] = getLabelPosition(x, y, width);
        ctx.beginPath();
        ctx.fillStyle = idx === selectedIndex ? SELECTED_COLOR : POINT_COLOR;
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = TEXT_COLOR;
        ctx.textAlign = "left";
        ctx.fillText(`(${Math.trunc(pt.temp)}°C,${Math.trunc(pt.speed)}%)`, tx, ty);
      });
    }
  }, [mode, fixSpeed, points, selectedIndex]);

  const updatePointAt = (idx: number, next: CurvePoint) => {
    const updated = points.map((p, i) => (i === idx ? next : p));
    const target = updated[idx];
    const sorted = sortCurvePoints(updated);
    const newIdx = sorted.indexOf(target);
    setPoints(sorted);
    setSelectedIndex(newIdx >= 0 ? newIdx : null);
  };

  const handleShortPress = (pos: CurvePoint) => {
    if (mode === "fixed") {
      setFixSpeed(pos.speed);
      return;
    }
    if (mode !== "curve") return;

    const hitIdx = points.findIndex((p) =>
      isPointClose(p, pos, POINT_HIT_RADIUS)
    );
    if (hitIdx >= 0) {
      if (fixedCountMode) {
        setSelectedIndex(hitIdx);
        return;
      }
      const next = points.filter((_, i) => i !== hitIdx);
      setPoints(next);
      setSelectedIndex(next.length > 0 ? Math.min(hitIdx, next.length - 1) : null);
    } else if (!fixedCountMode) {
      const next = sortCurvePoints([...points, pos]);
      const newIdx = next.indexOf(pos);
      setPoints(next);
      setSelectedIndex(newIdx);
    }
  };

  const handleLongPress = (pos: CurvePoint) => {
    if (mode === "fixed") {
      setFixSpeed(pos.speed);
      return;
    }
    if (mode !== "curve") return;
    const hitIdx = points.findIndex((p) =>
      isPointClose(p, pos, POINT_HIT_RADIUS)
    );
    if (hitIdx >= 0) {
      setSelectedIndex(hitIdx);
    }
  };

  const handleDragStart = (pos: CurvePoint): boolean => {
    if (mode === "fixed") {
      return Math.abs(pos.speed - fixSpeed) <= 4;
    }
    if (mode !== "curve") return false;
    const hitIdx = points.findIndex((p) =>
      isPointClose(p, pos, POINT_HIT_RADIUS)
    );
    if (hitIdx >= 0) {
      dragIndexRef.current = hitIdx;
      setSelectedIndex(hitIdx);
      return true;
    }
    return false;
  };

  const handleDragMove = (pos: CurvePoint) => {
    if (mode === "fixed") {
      setFixSpeed(pos.speed);
      return;
    }
    if (mode !== "curve" || dragIndexRef.current === null) return;
    const idx = dragIndexRef.current;
    const updated = points.map((p, i) => (i === idx ? pos : p));
    const sorted = sortCurvePoints(updated);
    const newIdx = sorted.indexOf(pos);
    dragIndexRef.current = newIdx;
    setPoints(sorted);
    setSelectedIndex(newIdx);
  };

  const addCurvePoint = () => {
    const temps = [0, ...points.map((p) => p.temp), 100].sort((a, b) => a - b);
    let maxGap = -1;
    let gapIdx = 1;
    for (let i = 1; i < temps.length; i++) {
      const gap = temps[i] - temps[i - 1];
      if (gap > maxGap) {
        maxGap = gap;
        gapIdx = i;
      }
    }
    const newTemp = Math.round((temps[gapIdx] + temps[gapIdx - 1]) / 2);
    const newPoint: CurvePoint = { temp: newTemp, speed: newTemp };
    const next = sortCurvePoints([...points, newPoint]);
    setPoints(next);
    setSelectedIndex(next.indexOf(newPoint));
  };

  const deleteSelectedPoint = () => {
    if (selectedIndex === null) return;
    const next = points.filter((_, i) => i !== selectedIndex);
    setPoints(next);
    setSelectedIndex(
      next.length > 0 ? Math.min(selectedIndex, next.length - 1) : null
    );
  };

  const selectPrevPoint = () => {
    if (points.length === 0) return;
    if (selectedIndex === null) {
      setSelectedIndex(points.length - 1);
    } else if (selectedIndex > 0) {
      setSelectedIndex(selectedIndex - 1);
    }
  };

  const selectNextPoint = () => {
    if (points.length === 0) return;
    if (selectedIndex === null) {
      setSelectedIndex(0);
    } else if (selectedIndex < points.length - 1) {
      setSelectedIndex(selectedIndex + 1);
    }
  };

  const resetDefaultPoints = () => {
    const seed = defaultCurvePoints?.length ? defaultCurvePoints : DEFAULT_CURVE;
    const next = sortCurvePoints(seed.map((p) => ({ ...p })));
    setPoints(next);
    setSelectedIndex(next.length > 0 ? 0 : null);
  };

  const handleSave = async () => {
    const trimmed = profileName.trim();
    if (!trimmed) {
      setErrorMsg("Enter a profile name.");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      const result = await saveProfile(initialName ?? null, trimmed, {
        mode,
        fix_speed: fixSpeed,
        curve_points: sortCurvePoints(points),
      });
      if (!result.ok) {
        setErrorMsg(result.error ?? "Failed to save profile.");
        return;
      }
      onSaved(result.state, trimmed);
      closeModal?.();
    } catch (err) {
      setErrorMsg(`Save failed: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const selectedPoint =
    selectedIndex !== null ? points[selectedIndex] ?? null : null;

  return (
    <ModalRoot onCancel={closeModal} onEscKeypress={closeModal}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "8px",
        }}
      >
        <div style={{ fontSize: "18px", fontWeight: 600, whiteSpace: "nowrap" }}>
          Profile Name
        </div>
        <div style={{ flex: 1 }}>
          <TextField
            value={profileName}
            onChange={(e) => {
              setProfileName(e.target.value);
              if (errorMsg) setErrorMsg("");
            }}
          />
        </div>
      </div>

      {errorMsg && (
        <div
          style={{
            color: "#ff6b6b",
            fontSize: "13px",
            marginBottom: "8px",
          }}
        >
          {errorMsg}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "300px 1fr",
          gap: "12px",
          marginBottom: "12px",
        }}
      >
        <FanCanvas
          width={300}
          height={300}
          style={{
            width: "300px",
            height: "300px",
            padding: 0,
            border: "1px solid #1a9fff",
            backgroundColor: "#1a1f2c",
            borderRadius: "4px",
          }}
          onInitCanvas={handleInitCanvas}
          onPointerShortPress={handleShortPress}
          onPointerLongPress={handleLongPress}
          onPointerDragStart={handleDragStart}
          onPointerDragMove={handleDragMove}
        />

        <div
          style={{
            maxHeight: "300px",
            overflowX: "hidden",
            overflowY: "auto",
          }}
        >
          <PanelSection>
            <SliderField
              label="Fan Mode"
              value={currentModeNotch}
              min={0}
              max={modeOptions.length - 1}
              step={1}
              notchCount={modeOptions.length}
              notchLabels={notchLabels}
              onChange={(idx: number) => {
                const picked = modeOptions[idx];
                if (picked) setMode(picked.value);
              }}
            />

            {mode === "fixed" && (
              <SliderField
                label="Fan Speed"
                value={fixSpeed}
                valueSuffix="%"
                showValue={true}
                min={0}
                max={100}
                step={1}
                onChange={(val: number) => setFixSpeed(val)}
              />
            )}

            {mode === "curve" && (
              <>
                <Field childrenLayout="below" highlightOnFocus={false}>
                  <Focusable
                    style={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-evenly",
                      padding: "0 4px",
                    }}
                  >
                    {!fixedCountMode && (
                      <CurveControlButton label="Add Point" onClick={addCurvePoint}>
                        <FiPlus />
                      </CurveControlButton>
                    )}
                    <CurveControlButton label="Previous Point" onClick={selectPrevPoint}>
                      <FiArrowLeft />
                    </CurveControlButton>
                    <CurveControlButton label="Next Point" onClick={selectNextPoint}>
                      <FiArrowRight />
                    </CurveControlButton>
                    {!fixedCountMode ? (
                      <CurveControlButton
                        label="Delete Point"
                        disabled={selectedPoint === null}
                        onClick={deleteSelectedPoint}
                      >
                        <FiTrash2 />
                      </CurveControlButton>
                    ) : (
                      <CurveControlButton label="Reset Curve" onClick={resetDefaultPoints}>
                        <FiRotateCcw />
                      </CurveControlButton>
                    )}
                  </Focusable>
                </Field>

                <SliderField
                  label="Temperature"
                  value={selectedPoint ? Math.trunc(selectedPoint.temp) : 0}
                  valueSuffix="°C"
                  showValue={true}
                  layout="inline"
                  disabled={selectedPoint === null}
                  min={0}
                  max={TEMP_MAX}
                  step={1}
                  onChange={(val: number) => {
                    if (selectedIndex !== null && selectedPoint) {
                      updatePointAt(selectedIndex, {
                        temp: val,
                        speed: selectedPoint.speed,
                      });
                    }
                  }}
                />

                <SliderField
                  label="Fan Speed"
                  value={selectedPoint ? Math.trunc(selectedPoint.speed) : 0}
                  valueSuffix="%"
                  showValue={true}
                  layout="inline"
                  disabled={selectedPoint === null}
                  min={0}
                  max={SPEED_MAX}
                  step={1}
                  onChange={(val: number) => {
                    if (selectedIndex !== null && selectedPoint) {
                      updatePointAt(selectedIndex, {
                        temp: selectedPoint.temp,
                        speed: val,
                      });
                    }
                  }}
                />
              </>
            )}
          </PanelSection>
        </div>
      </div>

      <Focusable
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "8px",
        }}
      >
        <DialogButton disabled={saving} onClick={handleSave}>
          {isEditing ? "Save" : "Create"}
        </DialogButton>
        <DialogButton onClick={closeModal}>Cancel</DialogButton>
      </Focusable>
    </ModalRoot>
  );
};
