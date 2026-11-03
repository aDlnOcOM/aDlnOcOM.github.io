import { svg, polygonCell } from "./board-common.mjs";
export function renderHex(root, state, geometry, context) {
  const board = svg("svg", { viewBox: "-280 -310 560 620", role: "grid", "aria-label": "Гексагональная доска Глинского · 91 поле", class: "variant-svg hex-board" });
  const size = 27;
  for (const cell of geometry.cells) {
    let center = [size * 1.5 * cell.q, size * Math.sqrt(3) * (cell.r + cell.q / 2)];
    if (context.flipped) center = center.map(value => -value);
    const points = Array.from({ length: 6 }, (_, i) => [center[0] + size * Math.cos(i * Math.PI / 3), center[1] + size * Math.sin(i * Math.PI / 3)]);
    const group = polygonCell(cell, state, context, points, center, 30);
    const label = svg("text", { x: center[0], y: center[1] + 18, class: "hex-coordinate", "aria-hidden": "true" });
    label.textContent = cell.name; group.append(label); board.append(group);
  }
  root.replaceChildren(board);
}
