import { PanelSectionRow } from "@decky/ui";
import { FC, useCallback, useEffect, useRef } from "react";
import { getLabelPosition, pointToCanvas, sortCurvePoints } from "../curveMath";
import { FanLiveStatus, FanProfile } from "../types";
import { FanCanvas } from "./FanCanvas";

const GRID_LINES = 9;
const GRID_COLOR = "#093455";
const LINE_COLOR = "#1E90FF";
const DOT_COLOR = "#00BFFF";
const POINT_COLOR = "#1A9FFF";

interface FanDisplayProps {
  profile: FanProfile | null;
  live: FanLiveStatus | undefined;
}

export const FanDisplay: FC<FanDisplayProps> = ({ profile, live }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleInitCanvas = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const step = 1 / (GRID_LINES + 1);

    ctx.clearRect(0, 0, width, height);

    // Background grid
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

    const mode = profile?.mode ?? "auto";

    // Draw target line / curve
    if (mode === "fixed" && profile) {
      const [, y] = pointToCanvas(
        { temp: 50, speed: profile.fix_speed },
        width,
        height
      );
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = 2;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    } else if (mode === "curve" && profile) {
      const sorted = sortCurvePoints(profile.curve_points);
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = 2;
      ctx.moveTo(0, height);
      for (const pt of sorted) {
        const [x, y] = pointToCanvas(pt, width, height);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, 0);
      ctx.stroke();

      for (const pt of sorted) {
        const [x, y] = pointToCanvas(pt, width, height);
        ctx.beginPath();
        ctx.fillStyle = POINT_COLOR;
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Legend
    ctx.beginPath();
    ctx.fillStyle = DOT_COLOR;
    ctx.textAlign = "left";
    ctx.font = "11px sans-serif";
    ctx.arc(12, 12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(mode === "auto" ? "Current (Auto)" : "Target", 22, 16);

    // Live indicator dot
    if (live) {
      const displaySpeed =
        mode === "auto" || live.target_percent === null
          ? live.rpm_percent
          : live.target_percent;
      const [dotX, dotY] = pointToCanvas(
        { temp: live.temp_c, speed: displaySpeed },
        width,
        height
      );
      const [labelX, labelY] = getLabelPosition(dotX, dotY, width);

      ctx.beginPath();
      ctx.fillStyle = DOT_COLOR;
      ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillText(
        `(${Math.trunc(live.temp_c)}°C, ${Math.trunc(displaySpeed)}%)`,
        labelX,
        labelY
      );
    }
  }, [profile, live]);

  return (
    <PanelSectionRow>
      <FanCanvas
        width={250}
        height={250}
        style={{
          width: "250px",
          height: "250px",
          border: "1px solid #1a9fff",
          padding: 0,
          backgroundColor: "#1a1f2c",
          borderRadius: "4px",
          marginTop: "8px",
          marginLeft: "8px",
        }}
        onInitCanvas={handleInitCanvas}
      />
    </PanelSectionRow>
  );
};
