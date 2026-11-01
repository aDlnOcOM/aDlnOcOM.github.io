import { owner, type } from "./core.mjs";

/** Castling remains on the army's original rank and level. */
export function castles(state, geometry, from, isChecked, apply, idAt) {
  const color = owner(state.board[from]);
  if (type(state.board[from]) !== "k" || state.moved.includes(from)) return [];
  if (from !== idAt(color, 4) || isChecked(state, color)) return [];
  const result = [];
  for (const [rookFile, destination, transit, emptyFiles] of [[7, 6, 5, [5, 6]], [0, 2, 3, [1, 2, 3]]]) {
    const rook = idAt(color, rookFile);
    if (state.board[rook] !== color + "r" || state.moved.includes(rook)) continue;
    if (emptyFiles.some(file => state.board[idAt(color, file)])) continue;
    const passage = { from, to: idAt(color, transit) };
    if (isChecked(apply(state, passage), color)) continue;
    const move = { from, to: idAt(color, destination), rook: { from: rook, to: idAt(color, transit) } };
    if (!isChecked(apply(state, move), color)) result.push(move);
  }
  return result;
}
