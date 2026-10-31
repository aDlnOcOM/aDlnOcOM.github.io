export const ORTHOGONAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const KING = [...ORTHOGONAL, ...DIAGONAL];
export const KNIGHT = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
export const squareId = (x, y) => `${x},${y}`;
export const squareName = (x, y) => `${String.fromCharCode(97 + x)}${y + 1}`;

export function squareGeometry(size = 8) {
  const cells = [];
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    cells.push({ id: squareId(x, y), x, y, name: squareName(x, y), color: (x + y) % 2 });
  }
  return { kind: "square", cells, byId: Object.fromEntries(cells.map(cell => [cell.id, cell])), size };
}

export function standardArmy(level = null) {
  const board = {};
  const rank = "rnbqkbnr";
  for (let x = 0; x < 8; x += 1) for (const [color, y, pawnY] of [["w", 0, 1], ["b", 7, 6]]) {
    const key = (file, row) => level === null ? squareId(file, row) : `${color === "w" ? 0 : 2},${file},${row}`;
    board[key(x, y)] = color + rank[x];
    board[key(x, pawnY)] = color + "p";
  }
  return board;
}
