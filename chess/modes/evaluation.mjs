import { owner, type, VALUES } from "./core.mjs";

export function evaluateVariant(state, rules, perspective) {
  let score = 0;
  for (const [id, piece] of Object.entries(state.board)) {
    const cell = rules.geometry.byId[id], color = owner(piece), sign = color === perspective ? 1 : state.mode === "three" ? -0.55 : -1;
    let bonus = 0;
    if (type(piece) === "p") {
      if (state.mode === "glinski") bonus = color === "w" ? (5 - cell.r) * 5 : (cell.r + 5) * 5;
      else if (state.mode === "three") bonus = cell.sector === ["w", "r", "b"].indexOf(color) ? cell.y * 8 : (7 - cell.y) * 8;
      else bonus = (color === "w" ? cell.y : (rules.geometry.size || 8) - 1 - cell.y) * 9;
    } else if (type(piece) !== "k" && cell.x !== undefined) bonus = Math.max(0, 5 - Math.abs(3.5 - cell.x) - Math.abs(3.5 - cell.y)) * 5;
    score += sign * (VALUES[type(piece)] + bonus);
  }
  if (rules.check(state, perspective)) score -= 70;
  return score;
}

export function searchProfile(difficulty, mode) {
  return {
    time: mode === "hexapawn" ? 2500 : 200 + difficulty * 110,
    depth: mode === "hexapawn" ? 20 : mode === "three" || mode === "millennium" ? 2 + Number(difficulty > 8) : 2 + Math.floor(difficulty / 4),
    mistake: difficulty >= 10 ? 0 : (10 - difficulty) / 22
  };
}
