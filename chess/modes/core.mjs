export const COLORS = { w: "Белые", r: "Красные", b: "Чёрные" };
export const VALUES = { p: 100, n: 320, b: 340, r: 520, q: 980, k: 30000 };
export const SYMBOLS = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
export const NAMES = { p: "пешка", n: "конь", b: "слон", r: "ладья", q: "ферзь", k: "король" };
export const enemy = color => color === "w" ? "b" : "w";
export const owner = piece => piece?.[0];
export const type = piece => piece?.[1];
export const copy = state => structuredClone(state);
export const unique = moves => [...new Map(moves.map(move => [`${move.from}:${move.to}:${move.promotion || ""}`, move])).values()];

export function newState(mode, board, extra = {}) {
  return { mode, board, turn: "w", ply: 0, halfmove: 0, ep: null, moved: [], last: null, ...extra };
}

export function movePiece(state, move) {
  const next = { ...state, board: { ...state.board }, moved: [...state.moved], ep: null };
  const piece = state.board[move.from];
  delete next.board[move.from];
  delete next.board[move.capture || move.to];
  next.board[move.to] = move.promotion ? owner(piece) + move.promotion : piece;
  if (!next.moved.includes(move.from)) next.moved.push(move.from);
  if (!next.moved.includes(move.to)) next.moved.push(move.to);
  if (move.rook) {
    next.board[move.rook.to] = next.board[move.rook.from];
    delete next.board[move.rook.from];
    next.moved.push(move.rook.from, move.rook.to);
  }
  if (move.double) next.ep = { target: move.double, capture: move.to, color: owner(piece) };
  next.halfmove = type(piece) === "p" || state.board[move.capture || move.to] ? 0 : state.halfmove + 1;
  next.ply += 1;
  next.last = { ...move };
  next.turn = enemy(state.turn);
  return next;
}

export function positionKey(state) {
  const relevant = [];
  if (state.mode === "atomic" || state.mode === "standard") {
    for (const y of [0, 7]) for (const x of [0, 4, 7]) relevant.push(`${x},${y}`);
  } else if (state.mode === "millennium") {
    for (const [z, y] of [[0, 0], [2, 7]]) for (const x of [0, 4, 7]) relevant.push(`${z},${x},${y}`);
    for (const [id, piece] of Object.entries(state.board)) if (type(piece) === "p") relevant.push(id);
  } else if (state.mode === "three") {
    for (let sector = 0; sector < 3; sector += 1) for (const x of [0, 4, 7]) relevant.push(`${sector},${x},0`);
  }
  return JSON.stringify([Object.entries(state.board).sort(), state.turn, state.ep, relevant.filter(id => state.moved.includes(id)).sort()]);
}
