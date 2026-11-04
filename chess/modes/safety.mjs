import { owner, type, enemy } from "./core.mjs";

export const kingSquare = (state, color) => Object.keys(state.board).find(id => state.board[id] === color + "k");

export function attacked(state, geometry, to, color, pseudo) {
  return Object.keys(state.board).some(from => owner(state.board[from]) === color && pseudo(state, geometry, from, true).some(move => move.to === to));
}

export function checked(state, geometry, color, pseudo) {
  const king = kingSquare(state, color);
  return !king || attacked(state, geometry, king, enemy(color), pseudo);
}

export function safeMoves(state, geometry, pseudo, apply, specials = () => [], promotion = move => [move], check = null) {
  const moves = [];
  for (const from of Object.keys(state.board)) {
    if (owner(state.board[from]) !== state.turn) continue;
    for (const move of [...pseudo(state, geometry, from), ...specials(state, geometry, from)]) {
      if (type(state.board[move.to]) === "k") continue;
      for (const candidate of promotion(move, state, geometry)) {
        const next = apply(state, candidate);
        if (!(check ? check(state.turn, next) : checked(next, geometry, state.turn, pseudo))) moves.push(candidate);
      }
    }
  }
  return moves;
}
