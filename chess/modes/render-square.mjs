import { squareButton } from "./board-common.mjs";

export function renderSquare(root, state, geometry, context) {
  const grid = document.createElement("div");
  grid.className = `variant-square-grid size-${geometry.size}`;
  grid.style.setProperty("--files", geometry.size);
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", state.mode === "hexapawn" ? "Hexapawn · доска 3 на 3" : "Атомные шахматы · доска 8 на 8");
  const cells = [...geometry.cells].sort((a, b) => context.flipped ? a.y - b.y || b.x - a.x : b.y - a.y || a.x - b.x);
  for (const cell of cells) grid.append(squareButton(cell, state, context));
  root.replaceChildren(grid);
}
