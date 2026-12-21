import { CurvePoint } from "./types";

export const TEMP_MIN = 0;
export const TEMP_MAX = 100;
export const SPEED_MIN = 0;
export const SPEED_MAX = 100;

export function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

export function sortCurvePoints(points: CurvePoint[]): CurvePoint[] {
  return [...points].sort((a, b) =>
    a.temp === b.temp ? a.speed - b.speed : a.temp - b.temp
  );
}

export function pointToCanvas(
  point: CurvePoint,
  width: number,
  height: number
): [number, number] {
  const x = clamp((point.temp / TEMP_MAX) * width, 0, width);
  const y = clamp((1 - point.speed / SPEED_MAX) * height, 0, height);
  return [x, y];
}

export function canvasToPoint(
  x: number,
  y: number,
  width: number,
  height: number
): CurvePoint {
  const temp = Math.round(clamp((x / width) * TEMP_MAX, TEMP_MIN, TEMP_MAX));
  const speed = Math.round(
    clamp((1 - y / height) * SPEED_MAX, SPEED_MIN, SPEED_MAX)
  );
  return { temp, speed };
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
  const textWidth = 56;
  const textHeight = 12;
  let offsetX: number;
  if (canX + textWidth / 2 >= width - 5) {
    offsetX = width - textWidth - canX;
  } else if (canX - textWidth / 2 <= 5) {
    offsetX = -canX + 4;
  } else {
    offsetX = -textWidth / 2 + 2;
  }
  const offsetY = canY - textHeight <= 5 ? textHeight + 6 : -textHeight;
  return [canX + offsetX, canY + offsetY];
}
