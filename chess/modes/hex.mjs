export const HEX_ROOK = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const HEX_BISHOP = HEX_ROOK.map(([q, r], i) => [q + HEX_ROOK[(i + 1) % 6][0], r + HEX_ROOK[(i + 1) % 6][1]]);
export const HEX_KNIGHT = HEX_ROOK.flatMap(([q, r], i) => [-1, 1].map(side => {
  const adjacent = HEX_ROOK[(i + side + 6) % 6];
  return [2 * q + adjacent[0], 2 * r + adjacent[1]];
}));
export const hexId = (q, r) => `${q},${r}`;
const FILES = "abcdefghikl";

export function hexGeometry() {
  const cells = [];
  for (let q = -5; q <= 5; q += 1) for (let r = -5; r <= 5; r += 1) {
    if (Math.abs(q + r) > 5) continue;
    const rank = Math.min(5, 5 - q) - r + 1;
    cells.push({ id: hexId(q, r), q, r, name: `${FILES[q + 5]}${rank}`, color: ((q - r) % 3 + 3) % 3 });
  }
  return { kind: "hex", cells, byId: Object.fromEntries(cells.map(cell => [cell.id, cell])) };
}
