/** A passing capture expires on the next move; the captured pawn is not at the target. */
export function validPassingCapture(state, move) {
  if (!move.capture) return true;
  return state.ep?.target === move.to && state.ep.capture === move.capture
    && state.ep.color !== state.turn && state.board[move.capture] === state.ep.color + "p"
    && !state.board[move.to];
}

export function passingRank(state, geometry, from) {
  const cell = geometry.byId[from];
  return cell.y === (state.turn === "w" ? 4 : 3);
}
