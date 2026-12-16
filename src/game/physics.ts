import { checkFulcrumCollision } from './fulcrum';
import { gridToWorld } from './hexGrid';
import {
  BUBBLE_DIAMETER,
  BUBBLE_RADIUS,
  FulcrumState,
  GridBubble,
  LAUNCHER_X,
  LAUNCHER_Y,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
} from './types';

export interface AimPathPoint {
  x: number;
  y: number;
}

export interface AimPreviewResult {
  points: AimPathPoint[];
  hitPoint: AimPathPoint;
  bounced: boolean;
}

export const LEFT_BOUNCE_X = PLAYFIELD_LEFT + BUBBLE_RADIUS;
export const RIGHT_BOUNCE_X = PLAYFIELD_RIGHT - BUBBLE_RADIUS;

/**
 * Reflects a position and horizontal velocity against the left and right playfield walls.
 * Returns true if a wall bounce occurred.
 */
export function applyWallBounce(pos: { x: number; vx: number }): boolean {
  let bounced = false;
  if (pos.x < LEFT_BOUNCE_X) {
    pos.x = LEFT_BOUNCE_X + (LEFT_BOUNCE_X - pos.x);
    pos.vx = Math.abs(pos.vx);
    bounced = true;
  } else if (pos.x > RIGHT_BOUNCE_X) {
    pos.x = RIGHT_BOUNCE_X - (pos.x - RIGHT_BOUNCE_X);
    pos.vx = -Math.abs(pos.vx);
    bounced = true;
  }
  return bounced;
}

/**
 * Checks if a circle at (x, y) collides with the ceiling, any grid bubble, or any fulcrum.
 */
export function detectCollision(
  x: number,
  y: number,
  ceilingY: number,
  grid: Map<string, GridBubble>,
  fulcrums: FulcrumState[]
):
  | { kind: 'ceiling' }
  | { kind: 'grid'; bubble: GridBubble; allTouched: GridBubble[] }
  | {
      kind: 'fulcrum';
      fulcrum: FulcrumState;
      hit: { kind: 'bubble'; bubble: import('./types').FulcrumBubble } | { kind: 'beam' };
    }
  | null {
  // 1. Top ceiling check
  if (y <= ceilingY + BUBBLE_RADIUS) {
    return { kind: 'ceiling' };
  }

  // 2. Main hex grid bubble collision
  const hitDist = BUBBLE_DIAMETER * 0.86;
  const hitDistSq = hitDist * hitDist;
  const touchDistSq = (BUBBLE_DIAMETER * 0.98) ** 2;

  let closest: GridBubble | null = null;
  let closestDistSq = hitDistSq;
  const allTouched: GridBubble[] = [];

  for (const bubble of grid.values()) {
    const pos = gridToWorld(bubble.row, bubble.col, ceilingY);
    const dx = x - pos.x;
    const dy = y - pos.y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= touchDistSq) {
      allTouched.push(bubble);
    }
    if (dSq < closestDistSq) {
      closestDistSq = dSq;
      closest = bubble;
    }
  }

  if (closest) {
    return { kind: 'grid', bubble: closest, allTouched };
  }

  // 3. Fulcrum block collision (bubbles or beam)
  for (const fulcrum of fulcrums) {
    const hit = checkFulcrumCollision(fulcrum, x, y, 0.86);
    if (hit) {
      return { kind: 'fulcrum', fulcrum, hit };
    }
  }

  return null;
}

/**
 * Traces the predicted aiming trajectory including up to `maxBounces` exact wall reflections.
 */
export function computeAimPreview(
  angle: number,
  ceilingY: number,
  grid: Map<string, GridBubble>,
  fulcrums: FulcrumState[],
  maxBounces: number
): AimPreviewResult {
  const stepSize = 5;
  let x = LAUNCHER_X + Math.cos(angle) * 34;
  let y = LAUNCHER_Y + Math.sin(angle) * 34;
  let vx = Math.cos(angle) * stepSize;
  const vy = Math.sin(angle) * stepSize;

  const points: AimPathPoint[] = [{ x, y }];
  let bounces = 0;

  const maxSteps = 260;
  for (let i = 0; i < maxSteps; i++) {
    x += vx;
    y += vy;

    const bounceObj = { x, vx };
    if (applyWallBounce(bounceObj)) {
      x = bounceObj.x;
      vx = bounceObj.vx;
      bounces++;
      points.push({ x, y });
      if (bounces > maxBounces) {
        return { points, hitPoint: { x, y }, bounced: bounces > 0 };
      }
    }

    const hit = detectCollision(x, y, ceilingY, grid, fulcrums);
    if (hit) {
      points.push({ x, y });
      return { points, hitPoint: { x, y }, bounced: bounces > 0 };
    }

    if (i % 3 === 0) {
      points.push({ x, y });
    }
  }

  return { points, hitPoint: { x, y }, bounced: bounces > 0 };
}
