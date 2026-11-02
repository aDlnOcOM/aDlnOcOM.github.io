import { owner, movePiece } from "./core.mjs";
import { pawnMoves } from "./movement.mjs";
import { passingRank } from "./en-passant.mjs";

export function millenniumPawns(state, geometry, from, attacks = false) {
  const color = owner(state.board[from]), d = color === "w" ? 1 : -1;
  const [z, , y] = from.split(",").map(Number);
  const first = !state.moved.includes(from) && z === (color === "w" ? 0 : 2) && y === (color === "w" ? 1 : 6);
  const forwards = [[0, 0, d], [-1, 0, 0], [1, 0, 0], [-1, 0, d], [1, 0, d]];
  const captures = [-1, 0, 1].flatMap(dz => [[dz, -1, d], [dz, 1, d]]);
  return pawnMoves(state, geometry, from, forwards, captures, first, attacks, passingRank(state, geometry, from));
}

export function millenniumApply(state, move) {
  const next = movePiece(state, move);
  const origin = move.from.split(",").map(Number), target = move.to.split(",").map(Number);
  if (move.double && origin[2] === target[2]) next.ep = null;
  if (state.board[move.from]?.[1] === "p" && origin[2] === target[2] && !state.board[move.capture || move.to] && !move.promotion) next.halfmove = state.halfmove + 1;
  return next;
}
