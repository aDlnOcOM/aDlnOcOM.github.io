import { enemy, owner, type } from "./core.mjs";

export function chessOutcome(state, legal, check, stalemateScore = null) {
  if (!legal(state).length) {
    if (check(state, state.turn)) return { winner: enemy(state.turn), reason: "Мат" };
    return stalemateScore ? { winner: enemy(state.turn), reason: "Пат · ¾ : ¼", points: stalemateScore } : { winner: null, reason: "Пат" };
  }
  if (state.halfmove >= 100) return { winner: null, reason: "50 ходов без взятия и продвижения пешки" };
  const pieces = Object.values(state.board);
  if (pieces.every(piece => type(piece) === "k")) return { winner: null, reason: "Недостаточно материала" };
  return null;
}

export function winnerLabel(result, colors) {
  return result.winner ? `${colors[result.winner]} победили · ${result.reason}` : `Ничья · ${result.reason}`;
}

export function material(state, color, values) {
  return Object.values(state.board).reduce((score, piece) => score + (owner(piece) === color ? 1 : -1) * values[type(piece)], 0);
}
