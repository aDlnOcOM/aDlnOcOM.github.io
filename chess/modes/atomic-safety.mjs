import { owner, type, enemy } from "./core.mjs";
import { kingSquare } from "./safety.mjs";
import { squarePseudo } from "./square-moves.mjs";
import { squareBoard } from "./standard.mjs";
import { atomicApply } from "./atomic-explosion.mjs";

export function atomicCheck(state, color) {
  if (!kingSquare(state, color)) return true;
  const attacker = enemy(color);
  if (!kingSquare(state, attacker)) return false;
  for (const [from, piece] of Object.entries(state.board)) {
    if (owner(piece) !== attacker || type(piece) === "k") continue;
    for (const move of squarePseudo(state, squareBoard, from)) {
      if (!state.board[move.capture || move.to]) continue;
      const next = atomicApply(state, move);
      if (!kingSquare(next, color) && kingSquare(next, attacker)) return true;
    }
  }
  return false;
}
