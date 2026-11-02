import { owner, unique } from "./core.mjs";

export function threeRays(state, geometry, from, diagonal, slide, attacks = false) {
  const result = [], color = owner(state.board[from]);
  for (let direction = 0; direction < 4; direction += 1) {
    const queue = [{ id: from, direction, visited: new Set([from]) }];
    while (queue.length) {
      const current = queue.pop(), cell = geometry.byId[current.id];
      const steps = diagonal ? cell.diagonals[current.direction].map(step => ({ id: step.id, direction: step.corner })) : [cell.steps[current.direction]].filter(Boolean);
      for (const step of steps) {
        if (current.visited.has(step.id)) continue;
        const target = state.board[step.id];
        if (attacks || owner(target) !== color) result.push({ from, to: step.id });
        if (slide && !target) queue.push({ ...step, visited: new Set([...current.visited, step.id]) });
      }
    }
  }
  return unique(result);
}

export function threeKnights(state, geometry, from, attacks = false) {
  const result = [], color = owner(state.board[from]);
  for (let direction = 0; direction < 4; direction += 1) {
    const first = geometry.byId[from].steps[direction];
    if (!first) continue;
    const second = geometry.byId[first.id].steps[first.direction];
    if (!second) continue;
    for (const turn of [-1, 1]) {
      const target = geometry.byId[second.id].steps[(second.direction + turn + 4) % 4];
      if (target && target.id !== from && (attacks || owner(state.board[target.id]) !== color)) result.push({ from, to: target.id });
    }
  }
  return unique(result);
}
