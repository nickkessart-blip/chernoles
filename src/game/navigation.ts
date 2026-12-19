export interface NavigationBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NavigationPoint {
  x: number;
  z: number;
}

interface GridCell extends NavigationPoint {
  index: number;
}

const NEIGHBORS = [
  { x: -1, z: 0, cost: 1 },
  { x: 1, z: 0, cost: 1 },
  { x: 0, z: -1, cost: 1 },
  { x: 0, z: 1, cost: 1 },
  { x: -1, z: -1, cost: Math.SQRT2 },
  { x: 1, z: -1, cost: Math.SQRT2 },
  { x: -1, z: 1, cost: Math.SQRT2 },
  { x: 1, z: 1, cost: Math.SQRT2 }
] as const;

/** A* on a compact, world-aligned grid. The caller owns collision truth. */
export function findPath(
  start: NavigationPoint,
  goal: NavigationPoint,
  bounds: NavigationBounds,
  isBlocked: (x: number, z: number) => boolean,
  cellSize = 0.5
): NavigationPoint[] {
  const columns = Math.ceil((bounds.maxX - bounds.minX) / cellSize);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / cellSize);
  const count = columns * rows;
  const center = (x: number, z: number): GridCell => ({
    x: bounds.minX + (x + 0.5) * cellSize,
    z: bounds.minZ + (z + 0.5) * cellSize,
    index: z * columns + x
  });
  const toCell = (point: NavigationPoint) => ({
    x: Math.max(0, Math.min(columns - 1, Math.floor((point.x - bounds.minX) / cellSize))),
    z: Math.max(0, Math.min(rows - 1, Math.floor((point.z - bounds.minZ) / cellSize)))
  });
  const blocked = new Uint8Array(count);
  for (let z = 0; z < rows; z++) {
    for (let x = 0; x < columns; x++) {
      const point = center(x, z);
      blocked[point.index] = isBlocked(point.x, point.z) ? 1 : 0;
    }
  }

  const nearestOpen = (origin: { x: number; z: number }): GridCell | null => {
    const maxRadius = 8;
    for (let radius = 0; radius <= maxRadius; radius++) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
          const x = origin.x + dx;
          const z = origin.z + dz;
          if (x < 0 || z < 0 || x >= columns || z >= rows) continue;
          const point = center(x, z);
          if (!blocked[point.index]) return point;
        }
      }
    }
    return null;
  };

  const startCell = nearestOpen(toCell(start));
  const goalCell = nearestOpen(toCell(goal));
  if (!startCell || !goalCell) return [];

  const gScore = new Float64Array(count).fill(Infinity);
  const cameFrom = new Int32Array(count).fill(-1);
  const closed = new Uint8Array(count);
  const open: Array<{ index: number; score: number }> = [];
  const heuristic = (x: number, z: number) => {
    const dx = Math.abs(x - goalCell.index % columns);
    const dz = Math.abs(z - Math.floor(goalCell.index / columns));
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const push = (index: number, score: number) => {
    open.push({ index, score });
    let child = open.length - 1;
    while (child > 0) {
      const parent = Math.floor((child - 1) / 2);
      if (open[parent].score <= open[child].score) break;
      [open[parent], open[child]] = [open[child], open[parent]];
      child = parent;
    }
  };
  const pop = () => {
    const first = open[0];
    const last = open.pop()!;
    if (open.length) {
      open[0] = last;
      let parent = 0;
      while (true) {
        const left = parent * 2 + 1;
        const right = left + 1;
        let smallest = parent;
        if (left < open.length && open[left].score < open[smallest].score) smallest = left;
        if (right < open.length && open[right].score < open[smallest].score) smallest = right;
        if (smallest === parent) break;
        [open[parent], open[smallest]] = [open[smallest], open[parent]];
        parent = smallest;
      }
    }
    return first;
  };

  gScore[startCell.index] = 0;
  push(startCell.index, heuristic(startCell.index % columns, Math.floor(startCell.index / columns)));
  while (open.length) {
    const current = pop().index;
    if (closed[current]) continue;
    if (current === goalCell.index) {
      const path: NavigationPoint[] = [];
      let cursor = current;
      while (cursor !== startCell.index) {
        path.push({ x: bounds.minX + ((cursor % columns) + 0.5) * cellSize, z: bounds.minZ + (Math.floor(cursor / columns) + 0.5) * cellSize });
        cursor = cameFrom[cursor];
        if (cursor < 0) return [];
      }
      path.reverse();
      path.push({ x: goalCell.x, z: goalCell.z });
      return path;
    }
    closed[current] = 1;
    const x = current % columns;
    const z = Math.floor(current / columns);
    for (const neighbor of NEIGHBORS) {
      const nx = x + neighbor.x;
      const nz = z + neighbor.z;
      if (nx < 0 || nz < 0 || nx >= columns || nz >= rows) continue;
      const next = nz * columns + nx;
      if (blocked[next] || closed[next]) continue;
      if (neighbor.x && neighbor.z) {
        if (blocked[z * columns + nx] || blocked[nz * columns + x]) continue;
      }
      const tentative = gScore[current] + neighbor.cost;
      if (tentative >= gScore[next]) continue;
      cameFrom[next] = current;
      gScore[next] = tentative;
      push(next, tentative + heuristic(nx, nz));
    }
  }
  return [];
}
