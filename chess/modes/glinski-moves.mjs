import { owner, type } from "./core.mjs";
import { HEX_ROOK, HEX_BISHOP, HEX_KNIGHT, hexId } from "./hex.mjs";
import { vectorMoves, pawnMoves } from "./movement.mjs";
import { GLINSKI_PAWNS, mirrorHex } from "./glinski-setup.mjs";
const starts = {
  w: new Set(GLINSKI_PAWNS.map(cell => hexId(...cell))),
  b: new Set(GLINSKI_PAWNS.map(cell => hexId(...mirrorHex(cell))))
};

export function glinskiPseudo(state, geometry, from, attacks = false) {
  const piece = state.board[from], color = owner(piece), kind = type(piece);
  if (kind === "p") {
    const d = color === "w" ? -1 : 1;
    return pawnMoves(state, geometry, from, [[0, d]], [[-1, 0], [1, -1]].map(vector => vector.map(value => color === "w" ? value : -value)), starts[color].has(from), attacks);
  }
  const vectors = kind === "n" ? HEX_KNIGHT : kind === "r" ? HEX_ROOK : kind === "b" ? HEX_BISHOP : [...HEX_ROOK, ...HEX_BISHOP];
  return vectorMoves(state, geometry, from, vectors, !["k", "n"].includes(kind), attacks);
}
