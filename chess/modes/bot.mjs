import { type, VALUES, positionKey } from "./core.mjs";
import { evaluateVariant, searchProfile } from "./evaluation.mjs";

export function chooseVariantMove(state, rules, difficulty = 5) {
  const profile = searchProfile(difficulty, state.mode), deadline = performance.now() + profile.time;
  const timeout = Symbol("timeout"), table = new Map();
  let nodes = 0;
  const initial = rules.legal(state);
  if (!initial.length) return { move: null, depth: 0, nodes };
  const priority = (position, move) => (VALUES[type(position.board[move.capture || move.to])] || 0) * 12 + (move.promotion ? VALUES[move.promotion] * 10 : 0) - (VALUES[type(position.board[move.from])] || 0);
  const ordered = (position, moves, principal) => [...moves].sort((a, b) => Number(b.to === principal?.to && b.from === principal?.from) - Number(a.to === principal?.to && a.from === principal?.from) || priority(position, b) - priority(position, a));
  function search(position, depth, alpha, beta, perspective, ply) {
    nodes += 1;
    if (performance.now() > deadline) throw timeout;
    const result = rules.outcome(position);
    if (result) return result.winner ? (result.winner === perspective ? 100000 - ply : -100000 + ply) : 0;
    if (!depth) return evaluateVariant(position, rules, perspective);
    const key = `${positionKey(position)}:${depth}:${perspective}`;
    const cached = table.get(key), originalAlpha = alpha, originalBeta = beta;
    if (cached) {
      if (cached.bound === "exact") return cached.score;
      if (cached.bound === "lower") alpha = Math.max(alpha, cached.score);
      if (cached.bound === "upper") beta = Math.min(beta, cached.score);
      if (alpha >= beta) return cached.score;
    }
    const maximizing = position.turn === perspective;
    let best = maximizing ? -Infinity : Infinity, cut = false;
    const moves = rules.legal(position);
    if (!moves.length) return evaluateVariant(position, rules, perspective);
    for (const move of ordered(position, moves)) {
      const next = rules.apply(position, move);
      const score = search(next, depth - 1, alpha, beta, perspective, ply + 1);
      best = maximizing ? Math.max(best, score) : Math.min(best, score);
      if (maximizing) alpha = Math.max(alpha, best); else beta = Math.min(beta, best);
      if (alpha >= beta) { cut = true; break; }
    }
    if (table.size < 12000) table.set(key, { score: best, bound: best <= originalAlpha ? "upper" : best >= originalBeta ? "lower" : "exact" });
    return best;
  }
  function searchThree(position, depth, ply) {
    nodes += 1;
    if (performance.now() > deadline) throw timeout;
    const colors = ["w", "r", "b"], result = rules.outcome(position);
    if (result) return Object.fromEntries(colors.map(color => [color, result.winner ? (result.winner === color ? 100000 - ply : -100000 + ply) : 0]));
    if (!depth) return Object.fromEntries(colors.map(color => [color, evaluateVariant(position, rules, color)]));
    const moves = rules.legal(position);
    if (!moves.length) return searchThree({ ...position, turn: colors[(colors.indexOf(position.turn) + 1) % 3] }, depth - 1, ply + 1);
    let selected = null;
    for (const move of ordered(position, moves)) {
      const scores = searchThree(rules.apply(position, move), depth - 1, ply + 1);
      if (!selected || scores[position.turn] > selected[position.turn]) selected = scores;
    }
    return selected;
  }
  let best = { move: ordered(state, initial)[0], depth: 0, nodes: 0 };
  for (let depth = 1; depth <= profile.depth; depth += 1) {
    try {
      let score = -Infinity, selected = best.move, alpha = -Infinity;
      for (const move of ordered(state, initial, best.move)) {
        const next = rules.apply(state, move);
        const candidate = state.mode === "three" ? searchThree(next, depth - 1, 1)[state.turn] : search(next, depth - 1, alpha, Infinity, state.turn, 1);
        if (candidate > score) { score = candidate; selected = move; }
        alpha = Math.max(alpha, score);
      }
      best = { move: selected, depth, nodes, score };
      if (Math.abs(score) > 99000) break;
    } catch (error) { if (error !== timeout) throw error; break; }
  }
  if (profile.mistake && Math.random() < profile.mistake) best.move = initial[Math.floor(Math.random() * initial.length)];
  return { ...best, nodes };
}
