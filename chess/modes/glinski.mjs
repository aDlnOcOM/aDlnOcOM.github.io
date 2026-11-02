import { movePiece } from "./core.mjs";
import { glinskiBoard, glinskiInitial } from "./glinski-setup.mjs";
import { glinskiPseudo } from "./glinski-moves.mjs";
import { checked, safeMoves } from "./safety.mjs";
import { promotions } from "./promotion.mjs";
import { chessOutcome } from "./outcome.mjs";

const check = (state, color) => checked(state, glinskiBoard, color, glinskiPseudo);
const promotion = (move, state, geometry) => promotions(move, state, geometry, (cell, color) => !geometry.byId[`${cell.q},${cell.r + (color === "w" ? -1 : 1)}`]);
const legal = state => safeMoves(state, glinskiBoard, glinskiPseudo, movePiece, undefined, promotion, (color, next) => check(next, color));
export const glinski = { geometry: glinskiBoard, initial: glinskiInitial, apply: movePiece, legal, check,
  outcome: state => chessOutcome(state, legal, check, [0.75, 0.25]) };
