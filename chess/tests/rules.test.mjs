import test from "node:test";
import assert from "node:assert/strict";
import { RULES } from "../modes/rules.mjs";
import { newState, movePiece, positionKey } from "../modes/core.mjs";
import { standardInitial, standardLegal } from "../modes/standard.mjs";
import { atomicApply } from "../modes/atomic-explosion.mjs";
import { atomicCheck } from "../modes/atomic-safety.mjs";
import { glinskiPseudo } from "../modes/glinski-moves.mjs";
import { millenniumPieces } from "../modes/millennium-moves.mjs";
import { millenniumPawns, millenniumApply } from "../modes/millennium-pawns.mjs";
import { threeKnights, threeRays } from "../modes/three-rays.mjs";
import { chooseVariantMove } from "../modes/bot.mjs";
import { BlitzClock, clockText } from "../modes/clock.mjs";

const targets = moves => moves.map(move => move.to).sort();
const has = (moves, from, to) => moves.some(move => move.from === from && move.to === to);

for (const [id, count, pieces, legal] of [["atomic", 64, 32, 20], ["hexapawn", 9, 6, 3], ["glinski", 91, 36, 51], ["millennium", 192, 32, 100], ["three", 96, 48, 20]]) {
  test(`${id}: correct board, armies and legal opening moves`, () => {
    const rules = RULES[id], state = rules.initial();
    assert.equal(rules.geometry.cells.length, count);
    assert.equal(Object.keys(state.board).length, pieces);
    assert.equal(rules.legal(state).length, legal);
    assert.equal(rules.outcome(state), null);
    assert.ok(Object.keys(state.board).every(cell => rules.geometry.byId[cell]));
  });
  test(`${id}: legal moves preserve source snapshots and own king`, () => {
    const rules = RULES[id], state = rules.initial(), before = structuredClone(state);
    for (const move of rules.legal(state)) {
      const after = rules.apply(state, move);
      assert.equal(after.ply, 1); assert.notEqual(after.turn, state.turn);
      if (id !== "hexapawn") assert.equal(rules.check(after, state.turn), false);
    }
    assert.deepEqual(state, before);
  });
}

test("standard move generator matches 20 / 400 perft", () => {
  const initial = standardInitial();
  assert.equal(standardLegal(initial).length, 20);
  assert.equal(standardLegal(initial).reduce((sum, move) => sum + standardLegal(movePiece(initial, move)).length, 0), 400);
});

test("pinned rook cannot expose its king", () => {
  const state = newState("standard", { "4,0": "wk", "4,1": "wr", "4,7": "br", "0,7": "bk" });
  assert.equal(has(standardLegal(state), "4,1", "3,1"), false);
  assert.equal(has(standardLegal(state), "4,1", "4,7"), true);
});

test("castling requires safe transit and unmoved original rook", () => {
  const state = newState("standard", { "4,0": "wk", "7,0": "wr", "0,7": "bk" });
  assert.ok(has(standardLegal(state), "4,0", "6,0"));
  assert.ok(!has(standardLegal({ ...state, moved: ["7,0"] }), "4,0", "6,0"));
  assert.ok(!has(standardLegal({ ...state, board: { ...state.board, "5,7": "br" } }), "4,0", "6,0"));
});

test("standard en passant removes the passing pawn and expires", () => {
  const state = newState("standard", { "0,0": "wk", "7,7": "bk", "4,4": "wp", "3,6": "bp" }, { turn: "b" });
  const next = movePiece(state, standardLegal(state).find(move => move.from === "3,6" && move.to === "3,4"));
  const move = standardLegal(next).find(move => move.from === "4,4" && move.to === "3,5");
  assert.equal(move.capture, "3,4");
  const after = movePiece(next, move);
  assert.equal(after.board["3,4"], undefined); assert.equal(after.ep, null);
});

test("square promotion offers four distinct pieces", () => {
  const state = newState("standard", { "0,0": "wk", "7,7": "bk", "2,6": "wp" });
  assert.deepEqual(standardLegal(state).filter(move => move.from === "2,6").map(move => move.promotion).sort(), ["b", "n", "q", "r"]);
});

test("atomic capture removes capturer, target and adjacent non-pawns", () => {
  const state = newState("atomic", { "0,0": "wk", "7,7": "bk", "3,3": "wr", "3,4": "bn", "4,4": "wb", "2,4": "bp", "4,5": "wp" });
  const next = atomicApply(state, { from: "3,3", to: "3,4" });
  assert.equal(next.board["3,4"], undefined); assert.equal(next.board["4,4"], undefined);
  assert.equal(next.board["2,4"], "bp"); assert.equal(next.board["4,5"], "wp");
});

test("atomic forbids a capture that explodes one's own king", () => {
  const state = newState("atomic", { "3,2": "wk", "7,7": "bk", "0,3": "wr", "3,3": "bn" });
  assert.equal(has(RULES.atomic.legal(state), "0,3", "3,3"), false);
});

test("atomic kings may touch but cannot capture", () => {
  const state = newState("atomic", { "4,3": "wk", "4,4": "bk", "3,3": "bp" });
  assert.equal(atomicCheck(state, "w"), false);
  assert.equal(has(RULES.atomic.legal(state), "4,3", "3,3"), false);
  assert.equal(has(RULES.atomic.legal(state), "4,3", "4,4"), false);
});

test("atomic explosion of enemy king overrides a separate check", () => {
  const state = newState("atomic", { "0,0": "wk", "6,7": "bk", "6,6": "bp", "6,1": "wr", "0,7": "br" });
  const move = RULES.atomic.legal(state).find(candidate => candidate.from === "6,1" && candidate.to === "6,6");
  assert.ok(move);
  assert.equal(RULES.atomic.outcome(atomicApply(state, move)).winner, "w");
});

test("atomic passing capture explodes around the landing square", () => {
  const state = newState("atomic", { "0,0": "wk", "7,7": "bk", "4,4": "wp", "3,4": "bp", "2,5": "br" }, { ep: { target: "3,5", capture: "3,4", color: "b" } });
  const move = RULES.atomic.legal(state).find(candidate => candidate.from === "4,4" && candidate.to === "3,5");
  assert.ok(move); const after = atomicApply(state, move);
  assert.equal(after.board["3,4"], undefined); assert.equal(after.board["3,5"], undefined); assert.equal(after.board["2,5"], undefined);
});

test("Hexapawn has no double move or promotion menu", () => {
  assert.ok(RULES.hexapawn.legal(RULES.hexapawn.initial()).every(move => !move.double && !move.promotion));
  const state = newState("hexapawn", { "0,1": "wp", "2,2": "bp" });
  assert.equal(RULES.hexapawn.outcome(movePiece(state, { from: "0,1", to: "0,2" })).winner, "w");
});

test("Hexapawn immobilization is a loss", () => {
  assert.equal(RULES.hexapawn.outcome(newState("hexapawn", { "0,0": "wp", "0,1": "bp" })).winner, "b");
});

test("Hexapawn maximum bot sees forced results to completion", () => {
  const result = chooseVariantMove(RULES.hexapawn.initial(), RULES.hexapawn, 12);
  assert.ok(result.move); assert.ok(result.depth >= 5); assert.ok(Math.abs(result.score) > 99000);
});

test("Glinski pieces use 6 rook / 6 bishop / 12 knight vectors", () => {
  const board = RULES.glinski.geometry;
  assert.equal(glinskiPseudo(newState("glinski", { "0,0": "wr" }), board, "0,0").length, 30);
  assert.equal(glinskiPseudo(newState("glinski", { "0,0": "wb" }), board, "0,0").length, 12);
  assert.equal(glinskiPseudo(newState("glinski", { "0,0": "wn" }), board, "0,0").length, 12);
});

test("Glinski bishop remains on one of three colors", () => {
  const geometry = RULES.glinski.geometry;
  for (const cell of geometry.cells) {
    const state = newState("glinski", { [cell.id]: "wb" });
    assert.ok(glinskiPseudo(state, geometry, cell.id).every(move => geometry.byId[move.to].color === cell.color));
  }
});

test("Glinski pawns capture along adjacent forward edges", () => {
  const state = newState("glinski", { "0,0": "wp", "-1,0": "bn", "1,-1": "bn" });
  assert.deepEqual(targets(glinskiPseudo(state, RULES.glinski.geometry, "0,0")), ["-1,0", "0,-1", "1,-1"]);
});

test("Glinski restores double move after capture onto a pawn starting cell", () => {
  const state = newState("glinski", { "-1,2": "wp" }, { moved: ["-1,2"] });
  assert.ok(glinskiPseudo(state, RULES.glinski.geometry, "-1,2").some(move => move.double));
});

test("Glinski promotion occurs at each file's far end", () => {
  const state = newState("glinski", { "0,5": "wk", "0,-5": "bk", "-5,1": "wp" });
  assert.equal(RULES.glinski.legal(state).filter(move => move.from === "-5,1" && move.to === "-5,0" && move.promotion).length, 4);
});

test("Millennium knight matches the published 1b1 example", () => {
  const state = newState("millennium", { "0,1,0": "wn" });
  const expected = ["0,0,2", "0,2,2", "0,3,1", "1,1,2", "1,3,0", "2,0,0", "2,1,1", "2,2,0"].sort();
  assert.deepEqual(targets(millenniumPieces(state, RULES.millennium.geometry, "0,1,0")), expected);
});

test("Millennium bishop uses space diagonals but not plane diagonals", () => {
  const state = newState("millennium", { "0,2,0": "wb" });
  const moves = millenniumPieces(state, RULES.millennium.geometry, "0,2,0");
  for (const to of ["0,0,2", "1,1,1", "1,3,1", "2,0,2", "2,4,2"]) assert.ok(moves.some(move => move.to === to));
  for (const to of ["1,2,0", "1,2,1", "2,4,0"]) assert.ok(!moves.some(move => move.to === to));
});

test("Millennium rook changes level along rank, file or vertical", () => {
  const state = newState("millennium", { "0,0,0": "wr" });
  const moves = millenniumPieces(state, RULES.millennium.geometry, "0,0,0");
  for (const to of ["1,0,0", "1,0,1", "1,1,0", "2,0,0", "2,0,2", "2,2,0"]) assert.ok(moves.some(move => move.to === to));
  assert.ok(!moves.some(move => move.to === "1,1,1"));
});

test("Millennium pawn first moves match the published 1e2 example", () => {
  const state = newState("millennium", { "0,4,1": "wp" });
  assert.deepEqual(targets(millenniumPawns(state, RULES.millennium.geometry, "0,4,1")), ["0,4,2", "0,4,3", "1,4,1", "1,4,2", "2,4,1", "2,4,3"].sort());
});

test("Millennium pawn changes level backwards but never retreats a rank", () => {
  const state = newState("millennium", { "1,4,2": "wp" }, { moved: ["1,4,2"] });
  assert.deepEqual(targets(millenniumPawns(state, RULES.millennium.geometry, "1,4,2")), ["0,4,2", "0,4,3", "1,4,3", "2,4,2", "2,4,3"].sort());
});

test("Millennium captures on six forward diagonals", () => {
  const state = newState("millennium", { "1,4,3": "wp" });
  assert.equal(millenniumPawns(state, RULES.millennium.geometry, "1,4,3", true).length, 6);
});

test("Millennium en passant crosses a level at the passed midpoint", () => {
  const state = newState("millennium", { "0,4,1": "wp", "0,3,3": "bp" });
  const next = millenniumApply(state, { from: "0,4,1", to: "2,4,3", double: "1,4,2" });
  const passing = millenniumPawns(next, RULES.millennium.geometry, "0,3,3").find(move => move.to === "1,4,2");
  assert.equal(passing.capture, "2,4,3");
});

test("Millennium vertical pawn move advances the fifty-move clock", () => {
  const state = newState("millennium", { "0,4,1": "wp" }, { halfmove: 9 });
  const next = millenniumApply(state, { from: "0,4,1", to: "2,4,1", double: "1,4,1" });
  assert.equal(next.ep, null); assert.equal(next.halfmove, 10);
});

test("Millennium promotes only on the enemy rank AND level", () => {
  const state = newState("millennium", { "0,0,0": "wk", "2,7,7": "bk", "0,2,6": "wp", "2,3,6": "wp" });
  const legal = RULES.millennium.legal(state);
  assert.ok(legal.some(move => move.to === "0,2,7" && !move.promotion));
  assert.equal(legal.filter(move => move.from === "2,3,6" && move.to === "2,3,7" && move.promotion).length, 4);
});

test("three-player mesh has reciprocal edges and one shared centre", () => {
  const geometry = RULES.three.geometry;
  for (const cell of geometry.cells) for (let direction = 0; direction < 4; direction += 1) {
    const step = cell.steps[direction]; if (!step) continue;
    const back = geometry.byId[step.id].steps[(step.direction + 2) % 4];
    assert.equal(back.id, cell.id);
  }
  assert.equal(geometry.cells.filter(cell => cell.diagonals.some(options => options.length > 1)).length, 6);
});

test("three-player rook crosses to another sector", () => {
  const state = newState("three", { "0,1,2": "wr" });
  assert.ok(threeRays(state, RULES.three.geometry, "0,1,2", false, true).some(move => !move.to.startsWith("0,")));
});

test("three-player bishops branch at the central vertex", () => {
  const state = newState("three", { "0,3,3": "wb" });
  assert.ok(threeRays(state, RULES.three.geometry, "0,3,3", true, false).filter(move => !move.to.startsWith("0,")).length >= 2);
});

test("three-player knight jumps ignore intervening armies", () => {
  const state = RULES.three.initial();
  assert.equal(threeKnights(state, RULES.three.geometry, "0,1,0").length, 2);
});

test("three-player turn order is white red black white", () => {
  const rules = RULES.three; let state = rules.initial();
  for (const expected of ["r", "b", "w"]) { state = rules.apply(state, rules.legal(state)[0]); assert.equal(state.turn, expected); }
});

test("three-player king capture wins immediately", () => {
  const rules = RULES.three;
  const state = newState("three", { "0,4,0": "wk", "1,4,0": "rk", "2,4,0": "bk", "1,4,1": "wq" });
  const next = rules.apply(state, { from: "1,4,1", to: "1,4,0" });
  assert.equal(rules.outcome(next).winner, "w");
});

test("blitz starts on first move, adds increment and charges elapsed time", () => {
  let time = 0; const clock = new BlitzClock(() => time);
  time += 60000; assert.equal(clock.read().w, 180000);
  clock.move("w", "b"); assert.equal(clock.read().w, 182000);
  time += 4000; assert.equal(clock.read().b, 176000);
  clock.move("b", "w"); assert.equal(clock.read().b, 178000);
});

test("blitz detects timeout even after a long background pause", () => {
  let time = 0; const clock = new BlitzClock(() => time);
  clock.move("w", "b"); time += 600000;
  assert.equal(clock.flag(), "b"); assert.equal(clock.read().b, 0);
  assert.equal(clock.move("b", "w"), "b");
});

test("blitz undo restores a clock snapshot without accumulating increments", () => {
  let time = 0; const clock = new BlitzClock(() => time);
  clock.move("w", "b"); time += 5000; clock.move("b", "w");
  clock.undo(0, "w"); assert.deepEqual(clock.read(), { w: 180000, b: 180000 }); assert.equal(clock.active, null);
  clock.move("w", "b"); assert.equal(clock.read().w, 182000);
});

test("clock formatting rounds upwards and never shows negative time", () => {
  assert.equal(clockText(180000), "3:00"); assert.equal(clockText(1), "0:01"); assert.equal(clockText(-20), "0:00");
});

test("repetition ignores irrelevant knight history but preserves castling rights", () => {
  const state = standardInitial();
  assert.equal(positionKey(state), positionKey({ ...state, moved: ["1,0", "2,2"] }));
  assert.notEqual(positionKey(state), positionKey({ ...state, moved: ["4,0"] }));
});

test("Glinski repetition ignores a bishop's move history", () => {
  const state = RULES.glinski.initial();
  assert.equal(positionKey(state), positionKey({ ...state, moved: ["0,3", "1,1"] }));
});

test("en passant cannot expose a horizontal rook attack on its own king", () => {
  const state = newState("standard", { "4,4": "wk", "5,4": "wp", "6,4": "bp", "7,4": "br", "0,7": "bk" }, { ep: { target: "6,5", capture: "6,4", color: "b" } });
  assert.equal(has(standardLegal(state), "5,4", "6,5"), false);
});

test("Glinski en passant removes an enemy pawn from the adjacent file", () => {
  const rules = RULES.glinski;
  const state = newState("glinski", { "0,5": "wk", "0,-5": "bk", "-1,-1": "bp", "0,0": "wp" }, { turn: "b" });
  const double = rules.legal(state).find(move => move.from === "-1,-1" && move.to === "-1,1");
  assert.ok(double); const next = rules.apply(state, double);
  const capture = rules.legal(next).find(move => move.from === "0,0" && move.to === "-1,0");
  assert.equal(capture.capture, "-1,1");
  assert.equal(rules.apply(next, capture).board["-1,1"], undefined);
});

test("Millennium castling moves both pieces on the original level", () => {
  const rules = RULES.millennium;
  const state = newState("millennium", { "0,4,0": "wk", "0,7,0": "wr", "2,4,7": "bk" });
  const castle = rules.legal(state).find(move => move.rook);
  assert.equal(castle.to, "0,6,0");
  const after = rules.apply(state, castle);
  assert.equal(after.board["0,5,0"], "wr"); assert.equal(after.board["0,7,0"], undefined);
});

test("three-player castling never crosses a sector seam", () => {
  const rules = RULES.three;
  const state = newState("three", { "0,4,0": "wk", "0,7,0": "wr", "1,4,0": "rk", "2,4,0": "bk" });
  const castle = rules.legal(state).find(move => move.rook);
  assert.equal(castle.to, "0,6,0"); assert.equal(castle.rook.to, "0,5,0");
});

test("three-player pawn offers four promotions at either enemy back rank", () => {
  const rules = RULES.three;
  for (const sector of [1, 2]) {
    const state = newState("three", { "0,4,0": "wk", "1,4,0": "rk", "2,4,0": "bk", [`${sector},0,1`]: "wp" });
    assert.equal(rules.legal(state).filter(move => move.to === `${sector},0,0` && move.promotion).length, 4);
  }
});

test("atomic rejects opening a queen blast attack after a seemingly normal capture", () => {
  const rules = RULES.atomic;
  let state = rules.initial();
  for (const [from, to] of [["4,1", "4,3"], ["3,6", "3,4"]]) state = rules.apply(state, rules.legal(state).find(move => move.from === from && move.to === to));
  assert.equal(has(rules.legal(state), "4,3", "3,4"), false);
});
