import { newState, type } from "./core.mjs";
import { standardArmy } from "./square.mjs";
import { spaceGeometry, spaceId } from "./space.mjs";
import { millenniumPieces } from "./millennium-moves.mjs";
import { millenniumPawns, millenniumApply } from "./millennium-pawns.mjs";
import { castles } from "./castling.mjs";
import { promotions, spaceLastRank } from "./promotion.mjs";
import { safeMoves, checked } from "./safety.mjs";
import { chessOutcome } from "./outcome.mjs";

const geometry = spaceGeometry();
const pseudo = (state, board, from, attacks = false) => type(state.board[from]) === "p" ? millenniumPawns(state, board, from, attacks) : millenniumPieces(state, board, from, attacks);
const check = (state, color) => checked(state, geometry, color, pseudo);
const specials = (state, board, from) => castles(state, board, from, check, millenniumApply, (color, file) => spaceId(color === "w" ? 0 : 2, file, color === "w" ? 0 : 7));
const promotion = (move, state, board) => promotions(move, state, board, spaceLastRank);
const legal = state => safeMoves(state, geometry, pseudo, millenniumApply, specials, promotion, (color, next) => check(next, color));
export const millennium = { geometry, initial: () => newState("millennium", standardArmy(0)), legal, apply: millenniumApply, check,
  outcome: state => chessOutcome(state, legal, check) };
