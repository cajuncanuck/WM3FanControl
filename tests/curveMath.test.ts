import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canvasToPoint,
  getAxisLabelLayout,
  getPlotRect,
  POINT_RADIUS,
  pointToCanvas,
  SPEED_MAX,
  TEMP_MAX,
} from "../src/curveMath.ts";

const WIDTH = 300;
const HEIGHT = 300;

describe("fan curve plot mapping", () => {
  it("insets extreme curve points so marker circles stay inside the canvas", () => {
    const plot = getPlotRect(WIDTH, HEIGHT);
    const extremes = [
      { temp: 0, speed: 0 },
      { temp: 0, speed: SPEED_MAX },
      { temp: TEMP_MAX, speed: 0 },
      { temp: TEMP_MAX, speed: SPEED_MAX },
      { temp: 85, speed: 100 },
    ];

    for (const point of extremes) {
      const [x, y] = pointToCanvas(point, WIDTH, HEIGHT);
      assert.ok(
        x - POINT_RADIUS >= 1,
        `point ${point.temp}/${point.speed} clips left: x=${x}`
      );
      assert.ok(
        x + POINT_RADIUS <= WIDTH - 1,
        `point ${point.temp}/${point.speed} clips right: x=${x}`
      );
      assert.ok(
        y - POINT_RADIUS >= 1,
        `point ${point.temp}/${point.speed} clips top: y=${y}`
      );
      assert.ok(
        y + POINT_RADIUS <= HEIGHT - 1,
        `point ${point.temp}/${point.speed} clips bottom: y=${y}`
      );
      assert.ok(x >= plot.x && x <= plot.x + plot.width);
      assert.ok(y >= plot.y && y <= plot.y + plot.height);
    }
  });

  it("round-trips plot corners through canvasToPoint", () => {
    const corners = [
      { temp: 0, speed: 0 },
      { temp: TEMP_MAX, speed: SPEED_MAX },
      { temp: 40, speed: 20 },
      { temp: 85, speed: 100 },
    ];

    for (const point of corners) {
      const [x, y] = pointToCanvas(point, WIDTH, HEIGHT);
      const mapped = canvasToPoint(x, y, WIDTH, HEIGHT);
      assert.equal(mapped.temp, point.temp);
      assert.equal(mapped.speed, point.speed);
    }
  });

  it("keeps axis tick labels inside the canvas and off the plot edges", () => {
    const labels = getAxisLabelLayout(WIDTH, HEIGHT, 9);
    const plot = getPlotRect(WIDTH, HEIGHT);

    assert.equal(labels.x.length, 5);
    assert.equal(labels.y.length, 10);
    for (let i = 1; i < labels.x.length; i++) {
      assert.ok(
        labels.x[i].x - labels.x[i - 1].x >= 36,
        `x labels ${labels.x[i - 1].text} and ${labels.x[i].text} collide`
      );
    }

    for (const label of labels.x) {
      assert.ok(label.x >= 2, `x label ${label.text} clips left`);
      assert.ok(label.x <= WIDTH - 2, `x label ${label.text} clips right`);
      assert.ok(
        label.y >= plot.y + plot.height + 2,
        `x label ${label.text} overlaps the plot`
      );
      assert.ok(label.y <= HEIGHT - 2, `x label ${label.text} clips bottom`);
    }

    for (const label of labels.y) {
      assert.ok(label.x <= plot.x - 2, `y label ${label.text} overlaps the plot`);
      assert.ok(label.x >= 2, `y label ${label.text} clips left`);
      assert.ok(label.y >= 2, `y label ${label.text} clips top`);
      assert.ok(label.y <= HEIGHT - 2, `y label ${label.text} clips bottom`);
    }

    const twentyC = labels.x[0];
    assert.equal(twentyC.text, "20°C");
    assert.ok(
      twentyC.x > plot.x + 8,
      "20°C label should sit under its tick, away from the curve origin"
    );
    assert.equal(labels.x[labels.x.length - 1].text, "100°C");
  });
});
