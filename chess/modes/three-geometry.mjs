const pointKey = point => point.map(value => value.toFixed(6)).join(",");
const midpoint = (a, b) => a.map((value, i) => (value + b[i]) / 2);
const mix = (a, b, t) => a.map((value, i) => value * (1 - t) + b[i] * t);
export const threeId = (sector, x, y) => `${sector},${x},${y}`;

/** Six quadrilateral patches, welded by shared edges into a 96-cell hexagon. */
export function threeGeometry() {
  const vertices = Array.from({ length: 6 }, (_, i) => {
    const angle = Math.PI * 2 / 3 - Math.PI / 3 * i;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const cells = [];
  for (let sector = 0; sector < 3; sector += 1) {
    const a = sector * 2;
    const left = vertices[a], right = vertices[(a + 1) % 6];
    const center = [0, 0], bottom = midpoint(left, right);
    const patches = [
      [left, bottom, center, midpoint(left, vertices[(a + 5) % 6])],
      [bottom, right, midpoint(right, vertices[(a + 2) % 6]), center]
    ];
    for (let x = 0; x < 8; x += 1) for (let y = 0; y < 4; y += 1) {
      const patch = patches[Math.floor(x / 4)], localX = x % 4;
      const at = (u, v) => mix(mix(patch[0], patch[1], u), mix(patch[3], patch[2], u), v);
      const polygon = [[localX, y], [localX + 1, y], [localX + 1, y + 1], [localX, y + 1]].map(([u, v]) => at(u / 4, v / 4));
      cells.push({ id: threeId(sector, x, y), sector, x, y, polygon, name: `${"WRB"[sector]}:${String.fromCharCode(97 + x)}${y + 1}`, color: (x + y + sector) % 2 });
    }
  }
  const byId = Object.fromEntries(cells.map(cell => [cell.id, cell]));
  const edges = new Map(), corners = new Map();
  for (const cell of cells) cell.polygon.forEach((point, i) => {
    const edgeKey = [pointKey(point), pointKey(cell.polygon[(i + 1) % 4])].sort().join("|");
    if (!edges.has(edgeKey)) edges.set(edgeKey, []);
    edges.get(edgeKey).push({ cell: cell.id, edge: i });
    const key = pointKey(point);
    if (!corners.has(key)) corners.set(key, []);
    corners.get(key).push({ cell: cell.id, corner: i });
  });
  for (const cell of cells) {
    cell.steps = cell.polygon.map((point, i) => {
      const key = [pointKey(point), pointKey(cell.polygon[(i + 1) % 4])].sort().join("|");
      const other = edges.get(key).find(entry => entry.cell !== cell.id);
      return other ? { id: other.cell, direction: (other.edge + 2) % 4 } : null;
    });
    cell.diagonals = cell.polygon.map(point => corners.get(pointKey(point)).filter(entry => entry.cell !== cell.id && !cell.steps.some(step => step?.id === entry.cell)).map(entry => ({ id: entry.cell, corner: (entry.corner + 2) % 4 })));
  }
  return { kind: "three", cells, byId };
}
