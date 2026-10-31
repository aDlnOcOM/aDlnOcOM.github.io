export const spaceId = (z, x, y) => `${z},${x},${y}`;
export const spaceName = (z, x, y) => `${z + 1}${String.fromCharCode(97 + x)}${y + 1}`;
const vectors = [];
for (let z = -1; z <= 1; z += 1) for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) {
  if (x || y || z) vectors.push([z, x, y]);
}
// Millennium bishops use spatial diagonals (all three axes), not plane diagonals.
export const SPACE_BISHOP = vectors.filter(([z, x, y]) => z === 0 ? x && y : x && y);
export const SPACE_ROOK = vectors.filter(([z, x, y]) => z === 0 ? Number(Boolean(x)) + Number(Boolean(y)) === 1 : !x || !y);
export const SPACE_KING = [...SPACE_BISHOP, ...SPACE_ROOK];
export const SPACE_KNIGHT = [];
for (let z = -2; z <= 2; z += 1) for (let x = -2; x <= 2; x += 1) for (let y = -2; y <= 2; y += 1) {
  if ([Math.abs(z), Math.abs(x), Math.abs(y)].sort().join("") === "012") SPACE_KNIGHT.push([z, x, y]);
}

export function spaceGeometry() {
  const cells = [];
  for (let z = 0; z < 3; z += 1) for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) {
    cells.push({ id: spaceId(z, x, y), z, x, y, name: spaceName(z, x, y), color: (x + y) % 2 });
  }
  return { kind: "space", cells, byId: Object.fromEntries(cells.map(cell => [cell.id, cell])) };
}
