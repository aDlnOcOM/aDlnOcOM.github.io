import { squareButton } from "./board-common.mjs";

export function renderSpace(root, state, geometry, context) {
  const stack = document.createElement("div");
  stack.className = "space-stack";
  for (const z of [2, 1, 0]) {
    const section = document.createElement("section"), heading = document.createElement("h3"), grid = document.createElement("div");
    section.className = "space-level";
    heading.textContent = `Уровень ${z + 1}${z === 0 ? " · Белые" : z === 2 ? " · Чёрные" : " · Центр"}`;
    grid.className = "variant-square-grid";
    grid.style.setProperty("--files", 8);
    grid.setAttribute("role", "grid"); grid.setAttribute("aria-label", `Millennium · уровень ${z + 1}`);
    const cells = geometry.cells.filter(cell => cell.z === z).sort((a, b) => context.flipped ? a.y - b.y || b.x - a.x : b.y - a.y || a.x - b.x);
    for (const cell of cells) grid.append(squareButton(cell, state, context));
    section.append(heading, grid); stack.append(section);
  }
  root.replaceChildren(stack);
}
