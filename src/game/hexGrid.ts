import {
  BUBBLE_DIAMETER,
  BUBBLE_RADIUS,
  COLS_EVEN,
  COLS_ODD,
  GridBubble,
  PLAYFIELD_LEFT,
  ROW_HEIGHT,
} from './types';

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function isOddRow(row: number): boolean {
  return ((row % 2) + 2) % 2 === 1;
}

export function getColsForRow(row: number): number {
  return isOddRow(row) ? COLS_ODD : COLS_EVEN;
}

export function isValidCell(row: number, col: number): boolean {
  return row >= 0 && col >= 0 && col < getColsForRow(row);
}

/**
 * Converts a hexagonal grid (row, col) to world pixel coordinates given the current ceilingY.
 */
export function gridToWorld(
  row: number,
  col: number,
  ceilingY: number
): { x: number; y: number } {
  const xOffset = isOddRow(row) ? BUBBLE_RADIUS : 0;
  const x = PLAYFIELD_LEFT + BUBBLE_RADIUS + xOffset + col * BUBBLE_DIAMETER;
  const y = ceilingY + BUBBLE_RADIUS + row * ROW_HEIGHT;
  return { x, y };
}

/**
 * Estimates the closest fractional hex cell for a world point (x, y).
 */
export function worldToApproxGrid(
  x: number,
  y: number,
  ceilingY: number
): { row: number; col: number } {
  const rawRow = (y - (ceilingY + BUBBLE_RADIUS)) / ROW_HEIGHT;
  const row = Math.max(0, Math.round(rawRow));
  const xOffset = isOddRow(row) ? BUBBLE_RADIUS : 0;
  const rawCol = (x - (PLAYFIELD_LEFT + BUBBLE_RADIUS + xOffset)) / BUBBLE_DIAMETER;
  const maxCol = getColsForRow(row) - 1;
  const col = Math.max(0, Math.min(maxCol, Math.round(rawCol)));
  return { row, col };
}

/**
 * Returns the up to 6 hexagonal neighbor coordinates for (row, col).
 */
export function getHexNeighbors(
  row: number,
  col: number
): Array<{ row: number; col: number }> {
  const odd = isOddRow(row);
  const offsets: ReadonlyArray<[number, number]> = odd
    ? [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ];

  const result: Array<{ row: number; col: number }> = [];
  for (const [dr, dc] of offsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (isValidCell(nr, nc)) {
      result.push({ row: nr, col: nc });
    }
  }
  return result;
}

/**
 * Finds the nearest available empty hex slot for a projectile at (x, y)
 * that is either on row 0 (ceiling) or adjacent to an existing grid bubble.
 */
export function findNearestSnapCell(
  x: number,
  y: number,
  ceilingY: number,
  grid: Map<string, GridBubble>
): { row: number; col: number } {
  const approx = worldToApproxGrid(x, y, ceilingY);

  const searchWithRadius = (
    radius: number,
    requireAttachment: boolean
  ): { row: number; col: number } | null => {
    let best: { row: number; col: number } | null = null;
    let bestDistSq = Infinity;

    const minRow = Math.max(0, approx.row - radius);
    const maxRow = approx.row + radius;

    for (let r = minRow; r <= maxRow; r++) {
      const maxCol = getColsForRow(r) - 1;
      const minC = Math.max(0, approx.col - radius);
      const maxC = Math.min(maxCol, approx.col + radius);

      for (let c = minC; c <= maxC; c++) {
        if (grid.has(cellKey(r, c))) continue;

        if (requireAttachment && r > 0) {
          const neighbors = getHexNeighbors(r, c);
          const hasOccupiedNeighbor = neighbors.some((n) =>
            grid.has(cellKey(n.row, n.col))
          );
          if (!hasOccupiedNeighbor) continue;
        }

        const pos = gridToWorld(r, c, ceilingY);
        const dx = pos.x - x;
        const dy = pos.y - y;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          best = { row: r, col: c };
        }
      }
    }

    return best;
  };

  return (
    searchWithRadius(2, true) ??
    searchWithRadius(4, true) ??
    searchWithRadius(3, false) ??
    approx
  );
}

/**
 * Finds all connected normal bubbles sharing the exact same color starting at (startRow, startCol).
 */
export function findColorCluster(
  grid: Map<string, GridBubble>,
  startRow: number,
  startCol: number
): GridBubble[] {
  const start = grid.get(cellKey(startRow, startCol));
  if (!start || start.special !== 'normal' || !start.color) {
    return [];
  }

  const targetColor = start.color;
  const visited = new Set<string>();
  const queue: GridBubble[] = [start];
  const cluster: GridBubble[] = [];
  visited.add(cellKey(startRow, startCol));

  while (queue.length > 0) {
    const current = queue.shift()!;
    cluster.push(current);

    for (const n of getHexNeighbors(current.row, current.col)) {
      const k = cellKey(n.row, n.col);
      if (visited.has(k)) continue;
      const neighbor = grid.get(k);
      if (neighbor && neighbor.special === 'normal' && neighbor.color === targetColor) {
        visited.add(k);
        queue.push(neighbor);
      }
    }
  }

  return cluster;
}

/**
 * Finds all bubbles NOT connected to the top ceiling (row 0) through any chain of bubbles.
 */
export function findFloatingBubbles(grid: Map<string, GridBubble>): GridBubble[] {
  const anchored = new Set<string>();
  const queue: GridBubble[] = [];

  for (const bubble of grid.values()) {
    if (bubble.row === 0) {
      const k = cellKey(bubble.row, bubble.col);
      anchored.add(k);
      queue.push(bubble);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const n of getHexNeighbors(current.row, current.col)) {
      const k = cellKey(n.row, n.col);
      if (anchored.has(k)) continue;
      const neighbor = grid.get(k);
      if (neighbor) {
        anchored.add(k);
        queue.push(neighbor);
      }
    }
  }

  const floating: GridBubble[] = [];
  for (const [k, bubble] of grid.entries()) {
    if (!anchored.has(k)) {
      floating.push(bubble);
    }
  }

  return floating;
}

/**
 * Finds all Rainbow bubbles in the grid adjacent to any cell in poppedCoords.
 */
export function findAdjacentRainbowBubbles(
  grid: Map<string, GridBubble>,
  poppedCoords: Array<{ row: number; col: number }>
): GridBubble[] {
  const found = new Map<string, GridBubble>();
  for (const coord of poppedCoords) {
    for (const n of getHexNeighbors(coord.row, coord.col)) {
      const k = cellKey(n.row, n.col);
      const b = grid.get(k);
      if (b && b.special === 'rainbow') {
        found.set(k, b);
      }
    }
  }
  return Array.from(found.values());
}
