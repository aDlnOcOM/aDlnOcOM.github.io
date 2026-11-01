import { newState } from "./core.mjs";
import { hexGeometry, hexId } from "./hex.mjs";
export const glinskiBoard = hexGeometry();
export const GLINSKI_PAWNS = [[-4, 5], [-3, 4], [-2, 3], [-1, 2], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1]];
export const mirrorHex = ([q, r]) => [q, -q - r];

export function glinskiInitial() {
  const board = {};
  const pieces = [[-3, 5, "r"], [-2, 5, "n"], [-1, 5, "q"], [0, 5, "b"], [0, 4, "b"], [0, 3, "b"], [1, 4, "k"], [2, 3, "n"], [3, 2, "r"], ...GLINSKI_PAWNS.map(([q, r]) => [q, r, "p"])];
  for (const [q, r, kind] of pieces) {
    board[hexId(q, r)] = "w" + kind;
    board[hexId(...mirrorHex([q, r]))] = "b" + kind;
  }
  return newState("glinski", board);
}
