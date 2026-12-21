import { CSSProperties, FC, PointerEvent, useEffect, useRef } from "react";
import { canvasToPoint } from "../curveMath";
import { CurvePoint } from "../types";

export interface FanCanvasProps {
  width: number;
  height: number;
  style?: CSSProperties;
  onInitCanvas?: (canvas: HTMLCanvasElement | null) => void;
  onPointerShortPress?: (point: CurvePoint) => void;
  onPointerLongPress?: (point: CurvePoint) => void;
  onPointerDragStart?: (point: CurvePoint) => boolean;
  onPointerDragMove?: (point: CurvePoint) => void;
}

const CLICK_TOLERANCE_PX = 4;
const LONG_PRESS_MS = 600;

export const FanCanvas: FC<FanCanvasProps> = ({
  width,
  height,
  style,
  onInitCanvas,
  onPointerShortPress,
  onPointerLongPress,
  onPointerDragStart,
  onPointerDragMove,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const downPos = useRef<[number, number] | null>(null);
  const downTime = useRef<number>(0);
  const isDragging = useRef<boolean>(false);

  useEffect(() => {
    onInitCanvas?.(canvasRef.current);
  }, [onInitCanvas]);

  const getRelativePoint = (
    e: PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number; point: CurvePoint } | null => {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { x, y, point: canvasToPoint(x, y, width, height) };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const rel = getRelativePoint(e);
    if (!rel) return;
    downPos.current = [rel.x, rel.y];
    downTime.current = Date.now();
    isDragging.current = Boolean(onPointerDragStart?.(rel.point));
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging.current) return;
    const rel = getRelativePoint(e);
    if (!rel) return;
    onPointerDragMove?.(rel.point);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const rel = getRelativePoint(e);
    if (rel && downPos.current) {
      const dx = Math.abs(rel.x - downPos.current[0]);
      const dy = Math.abs(rel.y - downPos.current[1]);
      if (dx <= CLICK_TOLERANCE_PX && dy <= CLICK_TOLERANCE_PX) {
        const elapsed = Date.now() - downTime.current;
        if (elapsed >= LONG_PRESS_MS) {
          onPointerLongPress?.(rel.point);
        } else {
          onPointerShortPress?.(rel.point);
        }
      }
    }
    downPos.current = null;
    isDragging.current = false;
  };

  const handlePointerLeave = () => {
    isDragging.current = false;
  };

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    />
  );
};
