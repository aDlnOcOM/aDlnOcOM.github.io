import { renderSquare } from "./render-square.mjs";
import { renderHex } from "./render-hex.mjs";
import { renderThree } from "./render-three.mjs";
import { renderSpace } from "./render-space.mjs";
import { owner, SYMBOLS, type } from "./core.mjs";
const renderers = { square: renderSquare, hex: renderHex, three: renderThree, space: renderSpace };

export function renderBoard(root, state, rules, selected, moves, flipped) {
  const focused = root.contains(document.activeElement) ? document.activeElement.closest("[data-cell]")?.dataset.cell : null;
  const checkedKings = new Set(Object.keys(state.board).filter(id => type(state.board[id]) === "k" && rules.check(state, owner(state.board[id]))));
  renderers[rules.geometry.kind](root, state, rules.geometry, { selected, targets: new Set(moves.map(move => move.to)), flipped, checkedKings });
  if (focused) root.querySelector(`[data-cell="${focused}"]`)?.focus({ preventScroll: true });
}

export function renderHistory(list, records, geometry, selectedIndex = records.length) {
  list.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("li"); empty.className = "history-empty"; empty.textContent = "Пока ходов нет"; list.append(empty); return;
  }
  records.forEach((record, index) => {
    const item = document.createElement("li"), button = document.createElement("button");
    button.className = `variant-history-entry${selectedIndex === index + 1 ? " active" : ""}`;
    button.type = "button"; button.dataset.variantHistory = index + 1;
    button.textContent = `${index + 1}. ${SYMBOLS[type(record.piece)]} ${geometry.byId[record.move.from].name} → ${geometry.byId[record.move.to].name}${record.move.promotion ? " = " + SYMBOLS[record.move.promotion] : ""}`;
    button.classList.add(`history-side-${owner(record.piece)}`); item.append(button); list.append(item);
  });
}
