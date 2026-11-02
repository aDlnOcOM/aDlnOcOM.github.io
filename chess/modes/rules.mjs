import { atomic } from "./atomic.mjs";
import { hexapawn } from "./hexapawn.mjs";
import { glinski } from "./glinski.mjs";
import { millennium } from "./millennium.mjs";
import { three } from "./three.mjs";
export const RULES = { atomic, hexapawn, glinski, millennium, three };

export function playMove(rules, state, move) {
  const next = rules.apply(state, move);
  return rules.settle ? rules.settle(next) : next;
}
