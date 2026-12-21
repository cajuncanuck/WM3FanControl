import { CurvePoint } from "./types";

export const TEMP_MIN = 0;
export const TEMP_MAX = 100;
export const SPEED_MIN = 0;
export const SPEED_MAX = 100;
export const POINT_RADIUS = 7;

/** Insets that keep markers, ticks, and axis labels off the canvas border. */
export const PLOT_PADDING = {
  left: 34,
  right: 20,
  top: 14,
  bottom: 22,
} as const;

export interface PlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AxisLabel {
  text: string;
  x: number;
  y: number;
  align: "left" | "right" | "center";
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

export function sortCurvePoints(points: CurvePoint[]): CurvePoint[] {
  return [...points].sort((a, b) =>
    a.temp === b.temp ? a.speed - b.speed : a.temp - b.temp
  );
}

export function getPlotRect(width: number, height: number): PlotRect {
  return {
    x: PLOT_PADDING.left,
    y: PLOT_PADDING.top,
    width: Math.max(1, width - PLOT_PADDING.left - PLOT_PADDING.right),
    height: Math.max(1, height - PLOT_PADDING.top - PLOT_PADDING.bottom),
  };
}

export function pointToCanvas(
  point: CurvePoint,
  width: number,
  height: number
): [number, number] {
  const plot = getPlotRect(width, height);
  const temp = clamp(point.temp, TEMP_MIN, TEMP_MAX);
  const speed = clamp(point.speed, SPEED_MIN, SPEED_MAX);
  const x = plot.x + (temp / TEMP_MAX) * plot.width;
  const y = plot.y + (1 - speed / SPEED_MAX) * plot.height;
  return [x, y];
}

export function canvasToPoint(
  x: number,
  y: number,
  width: number,
  height: number
): CurvePoint {
  const plot = getPlotRect(width, height);
  const temp = Math.round(
    clamp(((x - plot.x) / plot.width) * TEMP_MAX, TEMP_MIN, TEMP_MAX)
  );
  const speed = Math.round(
    clamp((1 - (y - plot.y) / plot.height) * SPEED_MAX, SPEED_MIN, SPEED_MAX)
  );
  return { temp, speed };
}

export function getAxisLabelLayout(
  width: number,
  height: number,
  gridLines: number
): { x: AxisLabel[]; y: AxisLabel[] } {
  const plot = getPlotRect(width, height);
  const steps = gridLines + 1;
  const xLabels: AxisLabel[] = [];
  const yLabels: AxisLabel[] = [];

  for (let i = 1; i <= steps; i++) {
    const frac = i / steps;
    const temp = Math.round((TEMP_MAX / steps) * i);
    const speed = Math.round((SPEED_MAX / steps) * i);
    // 10°C labels are wider than the tick spacing on a 300px canvas, so
    // print every other x tick and keep the full set of y-axis labels.
    if (temp % 20 === 0) {
      xLabels.push({
        text: `${temp}°C`,
        x: plot.x + frac * plot.width,
        y: height - 6,
        align: "center",
      });
    }
    yLabels.push({
      text: `${speed}%`,
      x: plot.x - 6,
      y: plot.y + (1 - frac) * plot.height + 3,
      align: "right",
    });
  }

  return { x: xLabels, y: yLabels };
}

export function isPointClose(
  a: CurvePoint,
  b: CurvePoint,
  threshold: number
): boolean {
  const dist = Math.hypot(a.temp - b.temp, a.speed - b.speed);
  return dist <= threshold;
}

export function getLabelPosition(
  canX: number,
  canY: number,
  width: number
): [number, number] {
  const textWidth = 72;
  const textHeight = 12;
  let offsetX: number;
  if (canX + textWidth / 2 >= width - 5) {
    offsetX = width - textWidth - canX;
  } else if (canX - textWidth / 2 <= 5) {
    offsetX = -canX + 4;
  } else {
    offsetX = -textWidth / 2 + 2;
  }
  const offsetY = canY - textHeight <= 16 ? textHeight + 6 : -textHeight;
  return [canX + offsetX, canY + offsetY];
}
