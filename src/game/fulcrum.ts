import {
  BUBBLE_DIAMETER,
  BUBBLE_RADIUS,
  FulcrumBubble,
  FulcrumState,
  LevelFulcrumSpec,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  ROW_HEIGHT,
} from './types';

export const BEAM_HALF_THICKNESS = 8;
export const MAX_FULCRUM_TILT = 0.62; // ~35.5 degrees max tilt

export function fulcrumKey(localRow: number, localCol: number): string {
  return `${localRow},${localCol}`;
}

export function fulcrumLocalPos(
  localRow: number,
  localCol: number
): { lx: number; ly: number } {
  const sign = localRow >= 0 ? 1 : -1;
  const absR = Math.abs(localRow);
  const ly = sign * (BEAM_HALF_THICKNESS + BUBBLE_RADIUS * 0.85 + (absR - 1) * ROW_HEIGHT);
  const lx =
    absR % 2 === 1
      ? (localCol + 0.5) * BUBBLE_DIAMETER
      : localCol * BUBBLE_DIAMETER;
  return { lx, ly };
}

export function localToWorld(
  fulcrum: FulcrumState,
  lx: number,
  ly: number,
  overrideAngle?: number
): { x: number; y: number } {
  const a = overrideAngle ?? fulcrum.angle;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return {
    x: fulcrum.pivotX + lx * cos - ly * sin,
    y: fulcrum.pivotY + lx * sin + ly * cos,
  };
}

export function worldToLocal(
  fulcrum: FulcrumState,
  wx: number,
  wy: number
): { lx: number; ly: number } {
  const dx = wx - fulcrum.pivotX;
  const dy = wy - fulcrum.pivotY;
  const cos = Math.cos(-fulcrum.angle);
  const sin = Math.sin(-fulcrum.angle);
  return {
    lx: dx * cos - dy * sin,
    ly: dx * sin + dy * cos,
  };
}

export function fulcrumBubbleWorldPos(
  fulcrum: FulcrumState,
  localRow: number,
  localCol: number,
  overrideAngle?: number
): { x: number; y: number } {
  const { lx, ly } = fulcrumLocalPos(localRow, localCol);
  return localToWorld(fulcrum, lx, ly, overrideAngle);
}

/**
 * Checks if a local slot is directly anchored onto the fulcrum beam itself.
 */
export function isBeamAnchoredSlot(
  fulcrum: FulcrumState,
  localRow: number,
  localCol: number
): boolean {
  if (Math.abs(localRow) !== 1) return false;
  return localCol >= -fulcrum.armSlots && localCol <= fulcrum.armSlots - 1;
}

/**
 * Returns valid hex neighbors on the same side of the fulcrum beam.
 */
export function getFulcrumNeighbors(
  localRow: number,
  localCol: number
): Array<{ localRow: number; localCol: number }> {
  const sign = localRow >= 0 ? 1 : -1;
  const absR = Math.abs(localRow);
  const isOddAbs = absR % 2 === 1;
  const neighbors: Array<{ localRow: number; localCol: number }> = [
    { localRow, localCol: localCol - 1 },
    { localRow, localCol: localCol + 1 },
  ];

  const adjacentCols = isOddAbs
    ? [localCol, localCol + 1]
    : [localCol - 1, localCol];

  // Next row further from beam
  const outerRow = sign * (absR + 1);
  for (const c of adjacentCols) {
    neighbors.push({ localRow: outerRow, localCol: c });
  }

  // Inner row closer to beam (cannot cross row 0 solid beam)
  if (absR > 1) {
    const innerRow = sign * (absR - 1);
    for (const c of adjacentCols) {
      neighbors.push({ localRow: innerRow, localCol: c });
    }
  }

  return neighbors;
}

/**
 * Recomputes left/right torque and target tilt angle from all attached bubbles.
 * Stone bubbles exert 2.2x weight!
 */
export function recomputeFulcrumBalance(fulcrum: FulcrumState): void {
  let leftWeight = 0;
  let rightWeight = 0;
  let netTorque = 0;

  for (const b of fulcrum.bubbles.values()) {
    const { lx } = fulcrumLocalPos(b.localRow, b.localCol);
    const weight = b.special === 'stone' ? 2.2 : 1.0;
    const leverArm = lx / BUBBLE_DIAMETER;
    netTorque += leverArm * weight;
    if (lx < -1) {
      leftWeight += weight;
    } else if (lx > 1) {
      rightWeight += weight;
    }
  }

  fulcrum.leftWeight = leftWeight;
  fulcrum.rightWeight = rightWeight;
  const rawAngle = netTorque * 0.145;
  fulcrum.targetAngle = Math.max(
    -MAX_FULCRUM_TILT,
    Math.min(MAX_FULCRUM_TILT, rawAngle)
  );
}

/**
 * Steps the spring-damped rotational physics of a fulcrum.
 * Returns true if the fulcrum swung rapidly enough to warrant a creak audio cue.
 */
export function stepFulcrumPhysics(fulcrum: FulcrumState, dt: number): boolean {
  const prevVel = fulcrum.angularVelocity;
  const stiffness = 26;
  const damping = 6.2;
  const accel =
    (fulcrum.targetAngle - fulcrum.angle) * stiffness -
    fulcrum.angularVelocity * damping;
  fulcrum.angularVelocity += accel * dt;
  fulcrum.angle += fulcrum.angularVelocity * dt;

  // Hard clamp to safe visual limits
  if (fulcrum.angle > MAX_FULCRUM_TILT + 0.08) {
    fulcrum.angle = MAX_FULCRUM_TILT + 0.08;
    fulcrum.angularVelocity *= -0.25;
  } else if (fulcrum.angle < -(MAX_FULCRUM_TILT + 0.08)) {
    fulcrum.angle = -(MAX_FULCRUM_TILT + 0.08);
    fulcrum.angularVelocity *= -0.25;
  }

  return Math.abs(prevVel) < 0.35 && Math.abs(fulcrum.angularVelocity) >= 0.35;
}

/**
 * Instantiates runtime FulcrumState from a LevelFulcrumSpec.
 */
export function createFulcrumFromSpec(
  spec: LevelFulcrumSpec,
  nextId: () => number
): FulcrumState {
  const bubbles = new Map<string, FulcrumBubble>();
  for (const b of spec.bubbles) {
    bubbles.set(fulcrumKey(b.localRow, b.localCol), {
      id: nextId(),
      localRow: b.localRow,
      localCol: b.localCol,
      color: b.color,
      special: b.special,
      scaleAnim: 1,
      morphFlash: 0,
      shimmerPhase: Math.random() * Math.PI * 2,
    });
  }

  const state: FulcrumState = {
    id: spec.id,
    pivotX: spec.pivotX,
    pivotY: spec.pivotY,
    armSlots: spec.armSlots,
    beamHalfLength: spec.armSlots * BUBBLE_DIAMETER + 6,
    beamHalfThickness: BEAM_HALF_THICKNESS,
    angle: 0,
    angularVelocity: 0,
    targetAngle: 0,
    leftWeight: 0,
    rightWeight: 0,
    bubbles,
  };

  recomputeFulcrumBalance(state);
  state.angle = state.targetAngle;
  return state;
}

/**
 * Finds the closest valid empty slot on a fulcrum for a colliding projectile at world (wx, wy).
 */
export function findNearestFulcrumSnap(
  fulcrum: FulcrumState,
  wx: number,
  wy: number
): { localRow: number; localCol: number } | null {
  const { lx, ly } = worldToLocal(fulcrum, wx, wy);
  const candidates = new Map<string, { localRow: number; localCol: number }>();

  // 1. All directly beam-anchored empty slots
  for (const row of [-1, 1]) {
    for (let c = -fulcrum.armSlots; c <= fulcrum.armSlots - 1; c++) {
      const k = fulcrumKey(row, c);
      if (!fulcrum.bubbles.has(k)) {
        candidates.set(k, { localRow: row, localCol: c });
      }
    }
  }

  // 2. All empty neighbors of existing fulcrum bubbles
  for (const b of fulcrum.bubbles.values()) {
    for (const n of getFulcrumNeighbors(b.localRow, b.localCol)) {
      if (Math.abs(n.localRow) > 5 || Math.abs(n.localCol) > fulcrum.armSlots + 2) {
        continue;
      }
      const k = fulcrumKey(n.localRow, n.localCol);
      if (!fulcrum.bubbles.has(k)) {
        candidates.set(k, n);
      }
    }
  }

  let best: { localRow: number; localCol: number } | null = null;
  let bestDistSq = Infinity;

  for (const cand of candidates.values()) {
    const pos = fulcrumLocalPos(cand.localRow, cand.localCol);
    // Keep snapped bubble inside playfield walls
    const world = localToWorld(fulcrum, pos.lx, pos.ly);
    if (
      world.x < PLAYFIELD_LEFT + BUBBLE_RADIUS - 4 ||
      world.x > PLAYFIELD_RIGHT - BUBBLE_RADIUS + 4
    ) {
      continue;
    }

    const dx = pos.lx - lx;
    const dy = pos.ly - ly;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = cand;
    }
  }

  return best;
}

/**
 * Finds connected same-color normal bubbles on a fulcrum starting at (localRow, localCol).
 */
export function findFulcrumColorCluster(
  fulcrum: FulcrumState,
  startRow: number,
  startCol: number
): FulcrumBubble[] {
  const start = fulcrum.bubbles.get(fulcrumKey(startRow, startCol));
  if (!start || start.special !== 'normal' || !start.color) {
    return [];
  }

  const targetColor = start.color;
  const visited = new Set<string>();
  const queue: FulcrumBubble[] = [start];
  const cluster: FulcrumBubble[] = [];
  visited.add(fulcrumKey(startRow, startCol));

  while (queue.length > 0) {
    const cur = queue.shift()!;
    cluster.push(cur);
    for (const n of getFulcrumNeighbors(cur.localRow, cur.localCol)) {
      const k = fulcrumKey(n.localRow, n.localCol);
      if (visited.has(k)) continue;
      const nb = fulcrum.bubbles.get(k);
      if (nb && nb.special === 'normal' && nb.color === targetColor) {
        visited.add(k);
        queue.push(nb);
      }
    }
  }

  return cluster;
}

/**
 * Finds all bubbles on a fulcrum that are no longer connected to a beam-anchored slot.
 */
export function findFloatingFulcrumBubbles(
  fulcrum: FulcrumState
): FulcrumBubble[] {
  const anchored = new Set<string>();
  const queue: FulcrumBubble[] = [];

  for (const [k, b] of fulcrum.bubbles.entries()) {
    if (isBeamAnchoredSlot(fulcrum, b.localRow, b.localCol)) {
      anchored.add(k);
      queue.push(b);
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const n of getFulcrumNeighbors(cur.localRow, cur.localCol)) {
      const k = fulcrumKey(n.localRow, n.localCol);
      if (anchored.has(k)) continue;
      const nb = fulcrum.bubbles.get(k);
      if (nb) {
        anchored.add(k);
        queue.push(nb);
      }
    }
  }

  const floating: FulcrumBubble[] = [];
  for (const [k, b] of fulcrum.bubbles.entries()) {
    if (!anchored.has(k)) {
      floating.push(b);
    }
  }
  return floating;
}

/**
 * Finds Rainbow bubbles on a fulcrum adjacent to any popped local coordinates.
 */
export function findAdjacentFulcrumRainbows(
  fulcrum: FulcrumState,
  poppedCoords: Array<{ localRow: number; localCol: number }>
): FulcrumBubble[] {
  const found = new Map<string, FulcrumBubble>();
  for (const coord of poppedCoords) {
    for (const n of getFulcrumNeighbors(coord.localRow, coord.localCol)) {
      const k = fulcrumKey(n.localRow, n.localCol);
      const b = fulcrum.bubbles.get(k);
      if (b && b.special === 'rainbow') {
        found.set(k, b);
      }
    }
  }
  return Array.from(found.values());
}

/**
 * Checks whether a point (wx, wy) collides with a fulcrum's solid beam or any attached bubble.
 */
export function checkFulcrumCollision(
  fulcrum: FulcrumState,
  wx: number,
  wy: number,
  hitRadiusFactor = 0.86
):
  | { kind: 'bubble'; bubble: FulcrumBubble }
  | { kind: 'beam' }
  | null {
  const hitDist = BUBBLE_DIAMETER * hitRadiusFactor;
  const hitDistSq = hitDist * hitDist;

  // Check attached bubbles first (closest bubble wins)
  let closestBubble: FulcrumBubble | null = null;
  let closestDistSq = hitDistSq;

  for (const b of fulcrum.bubbles.values()) {
    const pos = fulcrumBubbleWorldPos(fulcrum, b.localRow, b.localCol);
    const dx = wx - pos.x;
    const dy = wy - pos.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < closestDistSq) {
      closestDistSq = dSq;
      closestBubble = b;
    }
  }

  if (closestBubble) {
    return { kind: 'bubble', bubble: closestBubble };
  }

  // Check solid brass beam collision in local space
  const { lx, ly } = worldToLocal(fulcrum, wx, wy);
  const clampedX = Math.max(
    -fulcrum.beamHalfLength,
    Math.min(fulcrum.beamHalfLength, lx)
  );
  const clampedY = Math.max(
    -fulcrum.beamHalfThickness,
    Math.min(fulcrum.beamHalfThickness, ly)
  );
  const dx = lx - clampedX;
  const dy = ly - clampedY;
  const beamTouchDist = BUBBLE_RADIUS * 0.88;
  if (dx * dx + dy * dy <= beamTouchDist * beamTouchDist) {
    return { kind: 'beam' };
  }

  return null;
}
