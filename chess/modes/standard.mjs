import { newState, movePiece } from "./core.mjs";
import { squareGeometry, standardArmy, squareId } from "./square.mjs";
import { squarePseudo } from "./square-moves.mjs";
import { checked, safeMoves } from "./safety.mjs";
import { castles } from "./castling.mjs";
import { promotions, squareLastRank } from "./promotion.mjs";

export const squareBoard = squareGeometry();
export const squareCheck = (state, color) => checked(state, squareBoard, color, squarePseudo);
export const squareCastles = (state, geometry, from, check = squareCheck, apply = movePiece) => castles(state, geometry, from, check, apply, (color, file) => squareId(file, color === "w" ? 0 : 7));
export const squarePromotion = (move, state, geometry) => promotions(move, state, geometry, squareLastRank);
export const standardLegal = state => safeMoves(state, squareBoard, squarePseudo, movePiece, squareCastles, squarePromotion, (color, next) => squareCheck(next, color));
export const standardInitial = () => newState("standard", standardArmy());
