import { owner, type } from "./core.mjs";
import { ORTHOGONAL, DIAGONAL, KNIGHT, KING } from "./square.mjs";
import { vectorMoves, pawnMoves } from "./movement.mjs";

export function squarePseudo(state, geometry, from, attacks = false) {
  const piece = state.board[from], kind = type(piece), color = owner(piece);
  if (kind === "p") {
    const direction = color === "w" ? 1 : -1;
    const [, y] = from.split(",").map(Number);
    return pawnMoves(state, geometry, from, [[0, direction]], [[-1, direction], [1, direction]], y === (color === "w" ? 1 : 6), attacks);
  }
  const vectors = kind === "n" ? KNIGHT : kind === "k" ? KING : kind === "b" ? DIAGONAL : kind === "r" ? ORTHOGONAL : KING;
  return vectorMoves(state, geometry, from, vectors, !["k", "n"].includes(kind), attacks);
}
