import { PanelSectionRow } from "@decky/ui";
import { FC, useCallback, useEffect, useRef } from "react";
import {
  getLabelPosition,
  getPlotRect,
  pointToCanvas,
  sortCurvePoints,
} from "../curveMath";
import { drawFanGraphGrid } from "../fanGraph";
import { FanLiveStatus, FanProfile } from "../types";
import { FanCanvas } from "./FanCanvas";

const GRID_LINES = 9;
const LINE_COLOR = "#1E90FF";
const DOT_COLOR = "#00BFFF";
const POINT_COLOR = "#1A9FFF";
const DISPLAY_POINT_RADIUS = 4;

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
    const plot = getPlotRect(width, height);

    ctx.clearRect(0, 0, width, height);
    drawFanGraphGrid(ctx, width, height, GRID_LINES);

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
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.width, y);
      ctx.stroke();
    } else if (mode === "curve" && profile) {
      const sorted = sortCurvePoints(profile.curve_points);
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR;
      ctx.lineWidth = 2;
      ctx.moveTo(plot.x, plot.y + plot.height);
      for (const pt of sorted) {
        const [x, y] = pointToCanvas(pt, width, height);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(plot.x + plot.width, plot.y);
      ctx.stroke();

      for (const pt of sorted) {
        const [x, y] = pointToCanvas(pt, width, height);
        ctx.beginPath();
        ctx.fillStyle = POINT_COLOR;
        ctx.arc(x, y, DISPLAY_POINT_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Legend sits inside the padded plot so it stays clear of the border.
    ctx.beginPath();
    ctx.fillStyle = DOT_COLOR;
    ctx.textAlign = "left";
    ctx.font = "11px sans-serif";
    ctx.arc(plot.x + 10, plot.y + 10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(
      mode === "auto" ? "Current (Auto)" : "Target",
      plot.x + 20,
      plot.y + 14
    );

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

      const liveLabel = `(${Math.trunc(live.temp_c)}°C, ${Math.trunc(displaySpeed)}%)`;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1a1f2c";
      ctx.strokeText(liveLabel, labelX, labelY);
      ctx.fillStyle = DOT_COLOR;
      ctx.fillText(liveLabel, labelX, labelY);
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
