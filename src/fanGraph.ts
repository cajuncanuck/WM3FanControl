import {
  getAxisLabelLayout,
  getPlotRect,
} from "./curveMath";

const GRID_COLOR = "#093455";
const TEXT_COLOR = "#FFFFFF";

export function drawFanGraphGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gridLines: number
): void {
  const plot = getPlotRect(width, height);
  const step = 1 / (gridLines + 1);

  ctx.beginPath();
  ctx.strokeStyle = GRID_COLOR;
  ctx.lineWidth = 1;
  for (let i = 1; i <= gridLines + 1; i++) {
    const x = plot.x + step * i * plot.width;
    const y = plot.y + step * i * plot.height;
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.height);
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.width, y);
  }
  ctx.stroke();
}

export function drawFanGraphAxes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  gridLines: number
): void {
  const labels = getAxisLabelLayout(width, height, gridLines);
  ctx.fillStyle = TEXT_COLOR;
  ctx.font = "10px sans-serif";

  for (const label of labels.x) {
    ctx.textAlign = label.align;
    ctx.fillText(label.text, label.x, label.y);
  }
  for (const label of labels.y) {
    ctx.textAlign = label.align;
    ctx.fillText(label.text, label.x, label.y);
  }
}
