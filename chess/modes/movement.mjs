import { owner } from "./core.mjs";

export function vectorMoves(state, geometry, from, vectors, slide = false, attacks = false) {
  const result = [], origin = from.split(",").map(Number), color = owner(state.board[from]);
  for (const vector of vectors) {
    let coordinate = [...origin];
    do {
      coordinate = coordinate.map((value, i) => value + vector[i]);
      const to = coordinate.join(",");
      if (!geometry.byId[to]) break;
      const target = state.board[to];
      if (attacks || owner(target) !== color) result.push({ from, to });
      if (target || !slide) break;
    } while (true);
  }
  return result;
}

export function pawnMoves(state, geometry, from, forwards, captures, canDouble, attacks = false, canEnPassant = true) {
  const result = [], origin = from.split(",").map(Number), color = owner(state.board[from]);
  const destination = vector => origin.map((value, i) => value + vector[i]).join(",");
  if (!attacks) for (const vector of forwards) {
    const to = destination(vector);
    if (!geometry.byId[to] || state.board[to]) continue;
    result.push({ from, to });
    const twice = destination(vector.map(value => 2 * value));
    if (canDouble && geometry.byId[twice] && !state.board[twice]) result.push({ from, to: twice, double: to });
  }
  for (const vector of captures) {
    const to = destination(vector);
    if (!geometry.byId[to]) continue;
    if (attacks || (state.board[to] && owner(state.board[to]) !== color)) result.push({ from, to });
    else if (canEnPassant && state.ep?.target === to && state.ep.color !== color && state.board[state.ep.capture] === state.ep.color + "p") result.push({ from, to, capture: state.ep.capture });
  }
  return result;
}
