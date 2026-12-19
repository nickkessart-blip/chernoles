export interface MapPoint {
  x: number;
  z: number;
}

export type LaneId = 'north' | 'middle' | 'south';

export interface LaneDefinition {
  id: LaneId;
  name: string;
  width: number;
  points: readonly MapPoint[];
  color: number;
}

export const MAP_BOUNDS = { minX: -16, maxX: 16, minZ: -25, maxZ: 25 } as const;

export const MAP_BASES = {
  southwest: { id: 'oBereG', name: 'Оберег', position: { x: -13, z: 20 } },
  northeast: { id: 'mogilnik', name: 'Могильник', position: { x: 13, z: -20 } }
} as const;

/**
 * Three authored lane splines share the two base anchors but take distinct
 * routes through the current prototype playfield. Coordinates are gameplay
 * data; render meshes are generated separately from these center lines.
 */
export const LANES: readonly LaneDefinition[] = [
  {
    id: 'north',
    name: 'Корневая межа',
    width: 2.8,
    color: 0x5d5948,
    points: [
      { x: -13, z: 20 }, { x: -14, z: 13 }, { x: -13, z: 5 },
      { x: -10, z: -3 }, { x: -5, z: -10 }, { x: 3, z: -16 }, { x: 13, z: -20 }
    ]
  },
  {
    id: 'middle',
    name: 'Старая дорога',
    width: 3.2,
    color: 0x756348,
    points: [
      { x: -13, z: 20 }, { x: -8, z: 13 }, { x: -4, z: 6 },
      { x: 0, z: 0 }, { x: 4, z: -7 }, { x: 9, z: -14 }, { x: 13, z: -20 }
    ]
  },
  {
    id: 'south',
    name: 'Топкий путь',
    width: 2.8,
    color: 0x62624e,
    points: [
      { x: -13, z: 20 }, { x: -5, z: 17 }, { x: 3, z: 14 },
      { x: 10, z: 9 }, { x: 14, z: 2 }, { x: 14, z: -8 }, { x: 13, z: -20 }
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
