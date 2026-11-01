import { newState, owner, type, enemy } from "./core.mjs";
import { standardArmy } from "./square.mjs";
import { squarePseudo } from "./square-moves.mjs";
import { squareBoard, squareCastles, squarePromotion } from "./standard.mjs";
import { kingSquare } from "./safety.mjs";
import { chessOutcome } from "./outcome.mjs";
import { atomicApply } from "./atomic-explosion.mjs";
import { atomicCheck } from "./atomic-safety.mjs";

export function atomicLegal(state) {
  const result = [];
  for (const [from, piece] of Object.entries(state.board)) {
    if (owner(piece) !== state.turn) continue;
    const moves = [...squarePseudo(state, squareBoard, from), ...squareCastles(state, squareBoard, from, atomicCheck, atomicApply)];
    for (const move of moves) {
      if (type(piece) === "k" && state.board[move.capture || move.to]) continue;
      for (const candidate of squarePromotion(move, state, squareBoard)) {
        const next = atomicApply(state, candidate);
        if (!kingSquare(next, state.turn)) continue;
        if (!kingSquare(next, enemy(state.turn)) || !atomicCheck(next, state.turn)) result.push(candidate);
      }
    }
  }
  return result;
}

export const atomic = {
  geometry: squareBoard,
  initial: () => newState("atomic", standardArmy()),
  legal: atomicLegal, apply: atomicApply, check: atomicCheck,
  outcome(state) {
    for (const color of ["w", "b"]) if (!kingSquare(state, color)) return { winner: enemy(color), reason: "Взрыв короля" };
    return chessOutcome(state, atomicLegal, atomicCheck);
  }
};
