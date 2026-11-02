import { type } from "./core.mjs";
import { SPACE_BISHOP, SPACE_ROOK, SPACE_KING, SPACE_KNIGHT } from "./space.mjs";
import { vectorMoves } from "./movement.mjs";

export function millenniumPieces(state, geometry, from, attacks = false) {
  const kind = type(state.board[from]);
  const vectors = kind === "b" ? SPACE_BISHOP : kind === "r" ? SPACE_ROOK : kind === "n" ? SPACE_KNIGHT : SPACE_KING;
  return vectorMoves(state, geometry, from, vectors, !["n", "k"].includes(kind), attacks);
}
