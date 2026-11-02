import { newState, movePiece, owner, type } from "./core.mjs";
import { threeGeometry, threeId } from "./three-geometry.mjs";
import { threePseudo, THREE_COLORS } from "./three-moves.mjs";
import { kingSquare, attacked } from "./safety.mjs";
import { castles } from "./castling.mjs";
import { promotions } from "./promotion.mjs";

const geometry = threeGeometry();
const check = (state, color) => !kingSquare(state, color) || THREE_COLORS.some(other => other !== color && attacked(state, geometry, kingSquare(state, color), other, threePseudo));
function apply(state, move) {
  const next = movePiece(state, move);
  next.turn = THREE_COLORS[(THREE_COLORS.indexOf(state.turn) + 1) % 3];
  if (type(state.board[move.to]) === "k") next.winner = state.turn;
  return next;
}
function legal(state) {
  const result = [];
  for (const [from, piece] of Object.entries(state.board)) {
    if (owner(piece) !== state.turn) continue;
    const specials = castles(state, geometry, from, check, apply, (color, file) => threeId(THREE_COLORS.indexOf(color), file, 0));
    for (const move of [...threePseudo(state, geometry, from), ...specials]) {
      for (const candidate of promotions(move, state, geometry, (cell, color) => cell.y === 0 && cell.sector !== THREE_COLORS.indexOf(color))) {
        if (!check(apply(state, candidate), state.turn)) result.push(candidate);
      }
    }
  }
  return result;
}
export const three = {
  geometry, check, apply, legal,
  initial() {
    const board = {};
    for (let sector = 0; sector < 3; sector += 1) for (let x = 0; x < 8; x += 1) {
      board[threeId(sector, x, 0)] = THREE_COLORS[sector] + "rnbqkbnr"[x];
      board[threeId(sector, x, 1)] = THREE_COLORS[sector] + "p";
    }
    return newState("three", board);
  },
  settle(state) {
    let next = state;
    for (let i = 0; i < 3 && !next.winner && !legal(next).length; i += 1) next = { ...next, turn: THREE_COLORS[(THREE_COLORS.indexOf(next.turn) + 1) % 3] };
    return next;
  },
  outcome(state) {
    if (state.winner) return { winner: state.winner, reason: "Взятие короля" };
    if (THREE_COLORS.every(color => !legal({ ...state, turn: color }).length)) return { winner: null, reason: "Ни у кого нет ходов" };
    return null;
  }
};
