import { describe, expect, it } from 'vitest';
import { GameEngine } from '../game/engine';
import {
  createFulcrumFromSpec,
  findFloatingFulcrumBubbles,
  findFulcrumColorCluster,
  fulcrumKey,
  getFulcrumNeighbors,
  isBeamAnchoredSlot,
  recomputeFulcrumBalance,
} from '../game/fulcrum';
import {
  cellKey,
  findAdjacentRainbowBubbles,
  findColorCluster,
  findFloatingBubbles,
  findNearestSnapCell,
  getHexNeighbors,
  gridToWorld,
  isValidCell,
} from '../game/hexGrid';
import { LEVELS } from '../game/levels';
import { LEFT_BOUNCE_X, RIGHT_BOUNCE_X, applyWallBounce } from '../game/physics';
import {
  BASE_CEILING_Y,
  BUBBLE_DIAMETER,
  GridBubble,
  ROW_HEIGHT,
} from '../game/types';

function makeGridBubble(
  row: number,
  col: number,
  color: GridBubble['color'],
  special: GridBubble['special'] = 'normal',
  id = 1
): GridBubble {
  return {
    id,
    row,
    col,
    color,
    special,
    scaleAnim: 1,
    morphFlash: 0,
    shimmerPhase: 0,
  };
}

describe('Hexagonal Grid Math & Core Loop', () => {
  it('maintains symmetric hexagonal neighbor adjacency and exact 2R distance', () => {
    for (let r = 0; r < 6; r++) {
      const cols = r % 2 === 0 ? 8 : 7;
      for (let c = 0; c < cols; c++) {
        const p1 = gridToWorld(r, c, BASE_CEILING_Y);
        const neighbors = getHexNeighbors(r, c);
        for (const n of neighbors) {
          const p2 = gridToWorld(n.row, n.col, BASE_CEILING_Y);
          const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          expect(dist).toBeCloseTo(BUBBLE_DIAMETER, 3);

          // Symmetry check
          const reverse = getHexNeighbors(n.row, n.col);
          expect(reverse.some((rn) => rn.row === r && rn.col === c)).toBe(true);
        }
      }
    }
  });

  it('snaps a bubble to the nearest empty attached slot', () => {
    const grid = new Map<string, GridBubble>();
    grid.set(cellKey(0, 3), makeGridBubble(0, 3, 'red', 'normal', 1));

    const targetPos = gridToWorld(1, 3, BASE_CEILING_Y);
    const snap = findNearestSnapCell(
      targetPos.x + 2,
      targetPos.y + 4,
      BASE_CEILING_Y,
      grid
    );
    expect(snap).toEqual({ row: 1, col: 3 });
  });

  it('finds connected color clusters and excludes stone/rainbow/star bubbles', () => {
    const grid = new Map<string, GridBubble>();
    grid.set(cellKey(0, 0), makeGridBubble(0, 0, 'red', 'normal', 1));
    grid.set(cellKey(0, 1), makeGridBubble(0, 1, 'red', 'normal', 2));
    grid.set(cellKey(1, 0), makeGridBubble(1, 0, 'red', 'normal', 3));
    grid.set(cellKey(0, 2), makeGridBubble(0, 2, null, 'stone', 4));
    grid.set(cellKey(1, 1), makeGridBubble(1, 1, null, 'rainbow', 5));

    const cluster = findColorCluster(grid, 0, 0);
    expect(cluster).toHaveLength(3);
  });

  it('detects floating avalanche bubbles when ceiling anchor is severed', () => {
    const grid = new Map<string, GridBubble>();
    // Anchored cluster on left
    grid.set(cellKey(0, 0), makeGridBubble(0, 0, 'blue', 'normal', 1));
    grid.set(cellKey(1, 0), makeGridBubble(1, 0, 'green', 'normal', 2));
    // Detached cluster (including stone bubble!) on right
    grid.set(cellKey(2, 5), makeGridBubble(2, 5, 'yellow', 'normal', 3));
    grid.set(cellKey(3, 5), makeGridBubble(3, 5, null, 'stone', 4));

    const floating = findFloatingBubbles(grid);
    expect(floating).toHaveLength(2);
    expect(floating.map((b) => b.id).sort()).toEqual([3, 4]);
  });

  it('finds adjacent rainbow bubbles next to popped coordinates', () => {
    const grid = new Map<string, GridBubble>();
    grid.set(cellKey(1, 1), makeGridBubble(1, 1, null, 'rainbow', 10));
    grid.set(cellKey(0, 5), makeGridBubble(0, 5, null, 'rainbow', 11));

    const adjacent = findAdjacentRainbowBubbles(grid, [
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ]);
    expect(adjacent.map((b) => b.id)).toEqual([10]);
  });
});

describe('Wall Bouncing Physics', () => {
  it('reflects off left and right walls at exact opposite angle', () => {
    const leftHit = { x: LEFT_BOUNCE_X - 5, vx: -320 };
    expect(applyWallBounce(leftHit)).toBe(true);
    expect(leftHit.x).toBeCloseTo(LEFT_BOUNCE_X + 5, 5);
    expect(leftHit.vx).toBe(320);

    const rightHit = { x: RIGHT_BOUNCE_X + 7, vx: 410 };
    expect(applyWallBounce(rightHit)).toBe(true);
    expect(rightHit.x).toBeCloseTo(RIGHT_BOUNCE_X - 7, 5);
    expect(rightHit.vx).toBe(-410);
  });
});

describe('Pulley / Fulcrum Block Mechanics', () => {
  it('tilts right when right arm is heavier and left when left arm is heavier', () => {
    let id = 1;
    const fulcrum = createFulcrumFromSpec(
      {
        id: 'test-f',
        pivotX: 220,
        pivotY: 320,
        armSlots: 2,
        bubbles: [
          { localRow: 1, localCol: 0, color: 'red', special: 'normal' },
          { localRow: 1, localCol: 1, color: 'red', special: 'normal' },
        ],
      },
      () => id++
    );

    expect(fulcrum.targetAngle).toBeGreaterThan(0);

    // Add a heavy stone bubble hanging on the outer left side
    fulcrum.bubbles.set(fulcrumKey(1, -2), {
      id: id++,
      localRow: 1,
      localCol: -2,
      color: 'blue',
      special: 'normal',
      scaleAnim: 1,
      morphFlash: 0,
      shimmerPhase: 0,
    });
    fulcrum.bubbles.set(fulcrumKey(2, -2), {
      id: id++,
      localRow: 2,
      localCol: -2,
      color: null,
      special: 'stone',
      scaleAnim: 1,
      morphFlash: 0,
      shimmerPhase: 0,
    });

    recomputeFulcrumBalance(fulcrum);
    expect(fulcrum.leftWeight).toBeGreaterThan(fulcrum.rightWeight);
    expect(fulcrum.targetAngle).toBeLessThan(0);
  });

  it('maintains symmetric fulcrum local hex neighbors and detects floating bubbles', () => {
    const n1 = getFulcrumNeighbors(1, -1);
    for (const n of n1) {
      const back = getFulcrumNeighbors(n.localRow, n.localCol);
      expect(
        back.some((b) => b.localRow === 1 && b.localCol === -1)
      ).toBe(true);
    }

    let id = 1;
    const fulcrum = createFulcrumFromSpec(
      {
        id: 'test-drop',
        pivotX: 220,
        pivotY: 320,
        armSlots: 2,
        bubbles: [
          { localRow: 1, localCol: 0, color: 'red', special: 'normal' },
          { localRow: 1, localCol: 1, color: 'red', special: 'normal' },
          // Detached bubble on row 2 with no row 1 parent on left
          { localRow: 2, localCol: -2, color: null, special: 'stone' },
        ],
      },
      () => id++
    );

    expect(findFulcrumColorCluster(fulcrum, 1, 0)).toHaveLength(2);
    const floating = findFloatingFulcrumBubbles(fulcrum);
    expect(floating).toHaveLength(1);
    expect(floating[0].special).toBe('stone');
  });
});

describe('GameEngine Integration: Specials, Ceiling Drops & Scoring', () => {
  it('triggers Star bubble to clear all matching-color bubbles on screen and morph adjacent rainbows', () => {
    const engine = new GameEngine();
    engine.loadStage(0, true);
    engine.grid.clear();
    engine.fulcrums = [];

    // Place Star bubble at (0, 3), Red bubbles across the top, Blue anchored, Rainbow next to Red
    engine.grid.set(cellKey(0, 3), makeGridBubble(0, 3, null, 'star', 100));
    engine.grid.set(cellKey(0, 0), makeGridBubble(0, 0, 'red', 'normal', 101));
    engine.grid.set(cellKey(0, 7), makeGridBubble(0, 7, 'red', 'normal', 102));
    engine.grid.set(cellKey(0, 1), makeGridBubble(0, 1, null, 'rainbow', 103));
    engine.grid.set(cellKey(0, 6), makeGridBubble(0, 6, 'blue', 'normal', 104));
    // Stone hanging under red (0, 7) -> should drop in avalanche when (0, 7) is popped by Star!
    engine.grid.set(cellKey(1, 6), makeGridBubble(1, 6, null, 'stone', 105));
    // Actually attach stone strictly to (0,7) via (0,7)'s neighbor (1,6) -> wait (1,6) also touches (0,6)!
    // Put stone at (1, 0) under (0,0) and remove rainbow's support? No, put (0,7) isolated:
    engine.grid.delete(cellKey(0, 6));
    engine.grid.set(cellKey(0, 5), makeGridBubble(0, 5, 'blue', 'normal', 106));

    engine.currentColor = 'red';
    engine.aimAngle = -Math.PI / 2;
    expect(engine.fire()).toBe(true);

    // Step simulation until shot resolves
    for (let i = 0; i < 120 && engine.projectile !== null; i++) {
      engine.update(0.016);
    }

    // Star and all red bubbles popped; stone under (0,7) dropped as avalanche!
    expect(engine.grid.has(cellKey(0, 3))).toBe(false);
    expect(engine.grid.has(cellKey(0, 0))).toBe(false);
    expect(engine.grid.has(cellKey(0, 7))).toBe(false);
    expect(engine.grid.has(cellKey(1, 6))).toBe(false);
    // Blue remains untouched
    expect(engine.grid.has(cellKey(0, 5))).toBe(true);
    // Rainbow next to popped red (0,0) transformed into Red!
    const morphed = engine.grid.get(cellKey(0, 1));
    expect(morphed?.special).toBe('normal');
    expect(morphed?.color).toBe('red');
    expect(engine.lastAvalanche).toBeGreaterThanOrEqual(1);
    expect(engine.score).toBeGreaterThan(0);
  });

  it('drops the ceiling after shotsPerDrop shots and triggers loss on dead line breach', () => {
    const engine = new GameEngine();
    engine.loadStage(0, true);
    const initialTarget = engine.targetCeilingY;
    engine.triggerCeilingDrop();
    expect(engine.ceilingDrops).toBe(1);
    expect(engine.targetCeilingY).toBeCloseTo(initialTarget + ROW_HEIGHT, 3);

    // Push ceiling down repeatedly until bubbles cross dead line
    for (let i = 0; i < 15; i++) {
      engine.triggerCeilingDrop();
    }
    expect(engine.checkDeadLineBreach()).toBe(true);
  });

  it('auto-fires when the shot timer expires', () => {
    const engine = new GameEngine();
    engine.loadStage(0, true);
    engine.shotTimerRemaining = 0.05;
    engine.update(0.06);
    expect(engine.projectile).not.toBeNull();
    expect(engine.shotsFired).toBe(1);
  });
});

describe('Campaign Levels Solvability & Integrity Audit', () => {
  it('verifies all 12 stages have valid positions, anchored bubbles, and droppable stone bubbles', () => {
    expect(LEVELS).toHaveLength(12);

    for (const lvl of LEVELS) {
      const grid = new Map<string, GridBubble>();
      let id = 1;
      for (const spec of lvl.bubbles) {
        expect(isValidCell(spec.row, spec.col)).toBe(true);
        // Stone bubbles must NEVER sit directly on row 0 (ceiling)
        if (spec.special === 'stone') {
          expect(spec.row).toBeGreaterThan(0);
        }
        grid.set(
          cellKey(spec.row, spec.col),
          makeGridBubble(spec.row, spec.col, spec.color, spec.special, id++)
        );
      }

      // Zero floating bubbles at stage start
      expect(findFloatingBubbles(grid)).toHaveLength(0);

      // Verify fulcrums
      for (const fSpec of lvl.fulcrums) {
        const fulcrum = createFulcrumFromSpec(fSpec, () => id++);
        for (const b of fulcrum.bubbles.values()) {
          // Stone bubbles must NEVER be directly beam-anchored on a fulcrum
          if (b.special === 'stone') {
            expect(isBeamAnchoredSlot(fulcrum, b.localRow, b.localCol)).toBe(false);
          }
        }
        // Zero floating fulcrum bubbles at stage start
        expect(findFloatingFulcrumBubbles(fulcrum)).toHaveLength(0);
      }

      // Verify no stage starts already breaching the dead line
      const engine = new GameEngine();
      engine.loadStage(lvl.id - 1, true);
      expect(engine.checkDeadLineBreach()).toBe(false);
    }
  });
});
