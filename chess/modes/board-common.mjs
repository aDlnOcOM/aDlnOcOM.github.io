import { COLORS, NAMES, SYMBOLS, owner, type } from "./core.mjs";
export const svg = (tag, attributes = {}) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
};
export const cellLabel = (cell, piece) => piece ? `${COLORS[owner(piece)]}: ${NAMES[type(piece)]} · ${cell.name}` : `Пустое поле · ${cell.name}`;

export function cellClass(cell, state, selected, targets, checkedKings) {
  return ["variant-cell", `tone-${cell.color}`, state.board[cell.id] ? "occupied" : "", cell.id === selected ? "selected" : "", targets.has(cell.id) ? "possible" : "", [state.last?.from, state.last?.to].includes(cell.id) ? "last" : "", state.explosion?.includes(cell.id) ? "exploded" : "", checkedKings.has(cell.id) ? "check" : ""].filter(Boolean).join(" ");
}

export function squareButton(cell, state, context) {
  const button = document.createElement("button"), piece = state.board[cell.id];
  button.type = "button";
  button.className = cellClass(cell, state, context.selected, context.targets, context.checkedKings);
  button.dataset.cell = cell.id;
  button.setAttribute("role", "gridcell");
  button.setAttribute("aria-label", cellLabel(cell, piece));
  button.setAttribute("aria-selected", String(context.selected === cell.id));
  if (piece) {
    const figure = document.createElement("span");
    figure.className = `variant-piece side-${owner(piece)}`;
    figure.textContent = SYMBOLS[type(piece)];
    figure.setAttribute("aria-hidden", "true");
    button.append(figure);
  }
  const coordinate = document.createElement("span");
  coordinate.className = "variant-coordinate";
  coordinate.textContent = cell.name;
  coordinate.setAttribute("aria-hidden", "true");
  button.append(coordinate);
  return button;
}

export function polygonCell(cell, state, context, points, center, fontSize) {
  const piece = state.board[cell.id];
  const group = svg("g", { class: cellClass(cell, state, context.selected, context.targets, context.checkedKings), "data-cell": cell.id, role: "gridcell", tabindex: "0", "aria-label": cellLabel(cell, piece), "aria-selected": String(context.selected === cell.id) });
  group.append(svg("polygon", { points: points.map(point => point.join(",")).join(" ") }));
  const title = svg("title"); title.textContent = cellLabel(cell, piece); group.append(title);
  if (piece) {
    const figure = svg("text", { x: center[0], y: center[1], style: `font-size:${fontSize}px`, class: `variant-piece side-${owner(piece)}`, "aria-hidden": "true" });
    figure.textContent = SYMBOLS[type(piece)]; group.append(figure);
  } else if (context.targets.has(cell.id)) group.append(svg("circle", { cx: center[0], cy: center[1], r: fontSize / 8, class: "variant-dot" }));
  return group;
}
