import { newState, movePiece, owner, enemy } from "./core.mjs";
import { squareGeometry } from "./square.mjs";
import { pawnMoves } from "./movement.mjs";

const geometry = squareGeometry(3);
function legal(state) {
  return Object.keys(state.board).filter(from => owner(state.board[from]) === state.turn).flatMap(from => {
    const d = state.turn === "w" ? 1 : -1;
    return pawnMoves(state, geometry, from, [[0, d]], [[-1, d], [1, d]], false, false, false);
  });
}
export const hexapawn = {
  geometry,
  initial: () => newState("hexapawn", { "0,0": "wp", "1,0": "wp", "2,0": "wp", "0,2": "bp", "1,2": "bp", "2,2": "bp" }),
  legal, apply: movePiece, check: () => false,
  outcome(state) {
    for (const [id, piece] of Object.entries(state.board)) {
      if (Number(id.split(",")[1]) === (owner(piece) === "w" ? 2 : 0)) return { winner: owner(piece), reason: "Пешка дошла до последней линии" };
    }
    if (!legal(state).length) return { winner: enemy(state.turn), reason: "У соперника нет ходов" };
    return null;
  }
};
