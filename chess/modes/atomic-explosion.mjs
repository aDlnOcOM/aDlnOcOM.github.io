import { movePiece, type } from "./core.mjs";
import { KING, squareId } from "./square.mjs";

export function atomicApply(state, move) {
  const capture = Boolean(state.board[move.capture || move.to]);
  const next = movePiece(state, move);
  next.explosion = [];
  if (!capture) return next;
  const [x, y] = move.to.split(",").map(Number);
  for (const [dx, dy] of [[0, 0], ...KING]) {
    const id = squareId(x + dx, y + dy), piece = next.board[id];
    if (!piece || ((dx || dy) && type(piece) === "p")) continue;
    next.explosion.push(id);
    next.moved.push(id);
    delete next.board[id];
  }
  next.ep = null;
  return next;
}
