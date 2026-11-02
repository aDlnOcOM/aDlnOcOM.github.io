import { owner, type, unique } from "./core.mjs";
import { threeRays, threeKnights } from "./three-rays.mjs";
export const THREE_COLORS = ["w", "r", "b"];

export function threePawns(state, geometry, from, attacks = false) {
  const color = owner(state.board[from]), home = THREE_COLORS.indexOf(color), cell = geometry.byId[from];
  const forward = cell.sector === home ? 2 : 0;
  const result = [];
  const first = cell.steps[forward];
  if (!attacks && first && !state.board[first.id]) {
    result.push({ from, to: first.id });
    const second = geometry.byId[first.id].steps[first.direction];
    if (cell.sector === home && cell.y === 1 && second && !state.board[second.id]) result.push({ from, to: second.id, double: first.id });
  }
  const corners = forward === 2 ? [2, 3] : [0, 1];
  for (const corner of corners) for (const step of cell.diagonals[corner]) {
    const target = state.board[step.id];
    if (attacks || (target && owner(target) !== color)) result.push({ from, to: step.id });
    else if (state.ep?.target === step.id && state.ep.color !== color) result.push({ from, to: step.id, capture: state.ep.capture });
  }
  return unique(result);
}

export function threePseudo(state, geometry, from, attacks = false) {
  const kind = type(state.board[from]);
  if (kind === "p") return threePawns(state, geometry, from, attacks);
  if (kind === "n") return threeKnights(state, geometry, from, attacks);
  const diagonal = kind !== "r", straight = kind !== "b", slide = kind !== "k";
  return unique([...(diagonal ? threeRays(state, geometry, from, true, slide, attacks) : []), ...(straight ? threeRays(state, geometry, from, false, slide, attacks) : [])]);
}
