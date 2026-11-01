import { owner, type } from "./core.mjs";

export function promotions(move, state, geometry, isLastRank) {
  const piece = state.board[move.from];
  if (type(piece) !== "p" || !isLastRank(geometry.byId[move.to], owner(piece))) return [move];
  return ["q", "r", "b", "n"].map(promotion => ({ ...move, promotion }));
}

export const squareLastRank = (cell, color) => cell.y === (color === "w" ? 7 : 0);
export const spaceLastRank = (cell, color) => squareLastRank(cell, color) && cell.z === (color === "w" ? 2 : 0);
