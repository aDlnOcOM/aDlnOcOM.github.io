import { svg, polygonCell } from "./board-common.mjs";

export function renderThree(root, state, geometry, context) {
  const board = svg("svg", { viewBox: "-335 -320 670 640", role: "grid", "aria-label": "Общая доска на троих · 96 четырёхугольных полей", class: "variant-svg three-board" });
  const rotation = context.flipped ? -1 : 1;
  for (const cell of geometry.cells) {
    const points = cell.polygon.map(point => point.map(value => value * 300 * rotation));
    const center = [0, 1].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / 4);
    const group = polygonCell(cell, state, context, points, center, 29);
    const label = svg("text", { x: center[0], y: center[1] + 19, class: "three-coordinate", "aria-hidden": "true" });
    label.textContent = cell.name.split(":")[1]; group.append(label); board.append(group);
  }
  for (const [color, label, x, y] of [["w", "БЕЛЫЕ", 0, 300], ["r", "КРАСНЫЕ", 260, -151], ["b", "ЧЁРНЫЕ", -260, -151]]) {
    const text = svg("text", { x: x * rotation, y: y * rotation, class: `army-label army-${color}`, "aria-hidden": "true" }); text.textContent = label; board.append(text);
  }
  root.replaceChildren(board);
}
