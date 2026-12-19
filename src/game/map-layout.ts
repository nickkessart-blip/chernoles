export interface MapPoint { x: number; z: number; }
export type LaneId = 'north' | 'middle' | 'south';
export interface LaneDefinition { id: LaneId; name: string; width: number; points: readonly MapPoint[]; color: number; }

/**
 * The first prototype occupied only 32 x 50 world units. The MOBA blockout
 * now reserves a 160 x 160 field so lane travel, forests and objectives
 * have room to grow without changing the camera orientation.
 */
export const MAP_SCALE = 3.5;
const worldPoint = (x: number, z: number): MapPoint => ({ x: x * MAP_SCALE, z: z * MAP_SCALE });

export const MAP_BOUNDS = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 } as const;
export const MAP_BASES = {
  southwest: { id: 'oBereG', name: 'Оберег', position: worldPoint(-13, 20) },
  northeast: { id: 'mogilnik', name: 'Могильник', position: worldPoint(13, -20) }
} as const;

/** Lane gameplay splines; render ribbons are generated from these center lines. */
export const LANES: readonly LaneDefinition[] = [
  {
    id: 'north', name: 'Корневая межа', width: 9.8, color: 0x5d5948,
    points: [
      worldPoint(-13, 20), worldPoint(-14, 13), worldPoint(-13, 5),
      worldPoint(-10, -3), worldPoint(-5, -10), worldPoint(3, -16), worldPoint(13, -20)
    ]
  },
  {
    id: 'middle', name: 'Старая дорога', width: 11.2, color: 0x756348,
    points: [
      worldPoint(-13, 20), worldPoint(-8, 13), worldPoint(-4, 6),
      worldPoint(0, 0), worldPoint(4, -7), worldPoint(9, -14), worldPoint(13, -20)
    ]
  },
  {
    id: 'south', name: 'Топкий путь', width: 9.8, color: 0x62624e,
    points: [
      worldPoint(-13, 20), worldPoint(-5, 17), worldPoint(3, 14),
      worldPoint(10, 9), worldPoint(14, 2), worldPoint(14, -8), worldPoint(13, -20)
    ]
  }
];

/** Build a flat triangle-strip ribbon around a lane centerline. */
export function buildLaneRibbon(points: readonly MapPoint[], width: number, y = -0.035): {
  positions: Float32Array;
  indices: Uint16Array;
} {
  if (points.length < 2) throw new Error('A lane ribbon needs at least two points');
  if (!(width > 0)) throw new Error('A lane ribbon width must be positive');
  const positions = new Float32Array(points.length * 2 * 3);
  const indices = new Uint16Array((points.length - 1) * 6);
  for (let i = 0; i < points.length; i++) {
    const previous = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - previous.x;
    const dz = next.z - previous.z;
    const length = Math.hypot(dx, dz) || 1;
    const offsetX = (-dz / length) * width * 0.5;
    const offsetZ = (dx / length) * width * 0.5;
    const left = i * 6;
    positions[left] = points[i].x + offsetX;
    positions[left + 1] = y;
    positions[left + 2] = points[i].z + offsetZ;
    positions[left + 3] = points[i].x - offsetX;
    positions[left + 4] = y;
    positions[left + 5] = points[i].z - offsetZ;
    if (i < points.length - 1) {
      const vertex = i * 2;
      const index = i * 6;
      indices[index] = vertex;
      indices[index + 1] = vertex + 1;
      indices[index + 2] = vertex + 2;
      indices[index + 3] = vertex + 1;
      indices[index + 4] = vertex + 3;
      indices[index + 5] = vertex + 2;
    }
  }
  return { positions, indices };
}
