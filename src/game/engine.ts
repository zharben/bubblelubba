import { SteampunkAudio } from './audio';
import {
  createFulcrumFromSpec,
  findAdjacentFulcrumRainbows,
  findFloatingFulcrumBubbles,
  findFulcrumColorCluster,
  findNearestFulcrumSnap,
  fulcrumBubbleWorldPos,
  fulcrumKey,
  recomputeFulcrumBalance,
  stepFulcrumPhysics,
} from './fulcrum';
import {
  cellKey,
  findAdjacentRainbowBubbles,
  findColorCluster,
  findFloatingBubbles,
  findNearestSnapCell,
  gridToWorld,
} from './hexGrid';
import { LEVELS } from './levels';
import { applyWallBounce, computeAimPreview, detectCollision } from './physics';
import {
  ALL_COLORS,
  BASE_CEILING_Y,
  BUBBLE_RADIUS,
  BubbleColor,
  CANVAS_HEIGHT,
  COLOR_PALETTE,
  DEAD_LINE_Y,
  DIFFICULTY_CONFIGS,
  Difficulty,
  FallingBubble,
  FloatingText,
  FulcrumBubble,
  FulcrumState,
  GameStatus,
  GridBubble,
  HudSnapshot,
  LAUNCHER_X,
  LAUNCHER_Y,
  LevelDefinition,
  MAX_AIM_ANGLE,
  MIN_AIM_ANGLE,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  PROJECTILE_SPEED,
  PopParticle,
  Projectile,
  ROW_HEIGHT,
} from './types';

const STORAGE_BEST_KEY = 'bubblelubba_best_score_v1';
const STORAGE_STARS_KEY = 'bubblelubba_stage_stars_v1';

export class GameEngine {
  public status: GameStatus = 'title';
  public difficulty: Difficulty = 'standard';
  public stageIndex = 0;

  public grid = new Map<string, GridBubble>();
  public fulcrums: FulcrumState[] = [];
  public projectile: Projectile | null = null;
  public fallingBubbles: FallingBubble[] = [];
  public particles: PopParticle[] = [];
  public floatingTexts: FloatingText[] = [];

  public aimAngle = -Math.PI / 2;
  public gearAngle = 0;
  public currentColor: BubbleColor = 'red';
  public nextColor: BubbleColor = 'blue';

  public score = 0;
  public bestScore = 0;
  public stageStars: Record<number, number> = {};
  public starsEarned = 0;

  public shotsFired = 0;
  public shotsSinceDrop = 0;
  public ceilingDrops = 0;
  public visualCeilingY = BASE_CEILING_Y;
  public targetCeilingY = BASE_CEILING_Y;
  public ceilingShakeTimer = 0;
  public screenShakeTimer = 0;
  public screenShakeIntensity = 0;
  public launchRecoil = 0;

  public shotTimerRemaining = DIFFICULTY_CONFIGS.standard.shotTimerSeconds;
  private lastTimerTickSec = 4;

  public comboCount = 0;
  public lastAvalanche = 0;
  public dangerLevel = 0;
  public elapsedTime = 0;

  public readonly audio = new SteampunkAudio();

  private nextBubbleId = 1;
  private onHudChange?: (snapshot: HudSnapshot) => void;

  constructor(onHudChange?: (snapshot: HudSnapshot) => void) {
    this.onHudChange = onHudChange;
    this.loadPersistence();
    this.loadStage(0, false);
    this.status = 'title';
    this.emitHud();
  }

  public get currentLevel(): LevelDefinition {
    return LEVELS[this.stageIndex] ?? LEVELS[0];
  }

  public get shotsPerDrop(): number {
    const offset = DIFFICULTY_CONFIGS[this.difficulty].ceilingDropOffset;
    return Math.max(3, this.currentLevel.shotsPerDrop + offset);
  }

  public get shotsUntilDrop(): number {
    return Math.max(0, this.shotsPerDrop - this.shotsSinceDrop);
  }

  public get isCeilingWarning(): boolean {
    return this.status === 'playing' && this.shotsUntilDrop <= 1;
  }

  public setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    const maxTimer = DIFFICULTY_CONFIGS[diff].shotTimerSeconds;
    if (this.shotTimerRemaining > maxTimer) {
      this.shotTimerRemaining = maxTimer;
    }
    this.emitHud();
  }

  public startGame(stageIdx = 0): void {
    this.score = 0;
    this.loadStage(stageIdx, true);
  }

  public restartStage(): void {
    this.loadStage(this.stageIndex, true);
  }

  public nextStage(): void {
    const next = (this.stageIndex + 1) % LEVELS.length;
    this.loadStage(next, true);
  }

  public selectStage(stageIdx: number): void {
    const clamped = Math.max(0, Math.min(LEVELS.length - 1, stageIdx));
    this.loadStage(clamped, true);
  }

  public togglePause(): void {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.emitHud();
    } else if (this.status === 'paused') {
      this.status = 'playing';
      this.emitHud();
    }
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitHud();
    return muted;
  }

  public loadStage(index: number, beginPlaying = true): void {
    this.stageIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
    const level = this.currentLevel;

    this.grid.clear();
    this.fulcrums = [];
    this.projectile = null;
    this.fallingBubbles = [];
    this.particles = [];
    this.floatingTexts = [];

    this.aimAngle = -Math.PI / 2;
    this.shotsFired = 0;
    this.shotsSinceDrop = 0;
    this.ceilingDrops = 0;
    this.visualCeilingY = BASE_CEILING_Y;
    this.targetCeilingY = BASE_CEILING_Y;
    this.ceilingShakeTimer = 0;
    this.screenShakeTimer = 0;
    this.launchRecoil = 0;
    this.comboCount = 0;
    this.lastAvalanche = 0;
    this.starsEarned = 0;

    const maxTimer = DIFFICULTY_CONFIGS[this.difficulty].shotTimerSeconds;
    this.shotTimerRemaining = maxTimer;
    this.lastTimerTickSec = 4;

    for (const spec of level.bubbles) {
      this.grid.set(cellKey(spec.row, spec.col), {
        id: this.nextBubbleId++,
        row: spec.row,
        col: spec.col,
        color: spec.color,
        special: spec.special,
        scaleAnim: 1,
        morphFlash: 0,
        shimmerPhase: Math.random() * Math.PI * 2,
      });
    }

    for (const fSpec of level.fulcrums) {
      this.fulcrums.push(createFulcrumFromSpec(fSpec, () => this.nextBubbleId++));
    }

    this.currentColor = this.pickNextColor();
    this.nextColor = this.pickNextColor(this.currentColor);
    this.updateDangerLevel();

    if (beginPlaying) {
      this.status = 'playing';
    }
    this.emitHud();
  }

  public setAimAngle(angle: number): void {
    const clamped = Math.max(MIN_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, angle));
    const diff = clamped - this.aimAngle;
    if (Math.abs(diff) > 0.002) {
      this.aimAngle = clamped;
      this.gearAngle += diff * 2.4;
      if (this.status === 'playing' && Math.abs(diff) > 0.025) {
        this.audio.playAimTick();
      }
    }
  }

  public aimAtPoint(canvasX: number, canvasY: number): void {
    const dx = canvasX - LAUNCHER_X;
    const dy = canvasY - LAUNCHER_Y;
    // Prevent aiming downward below horizontal deadzone
    const clampedDy = Math.min(-18, dy);
    const angle = Math.atan2(clampedDy, dx);
    this.setAimAngle(angle);
  }

  public rotateAim(deltaRad: number): void {
    this.setAimAngle(this.aimAngle + deltaRad);
  }

  public fire(): boolean {
    if (this.status !== 'playing' || this.projectile !== null) {
      return false;
    }

    const angle = this.aimAngle;
    this.projectile = {
      x: LAUNCHER_X + Math.cos(angle) * 28,
      y: LAUNCHER_Y + Math.sin(angle) * 28,
      vx: Math.cos(angle) * PROJECTILE_SPEED,
      vy: Math.sin(angle) * PROJECTILE_SPEED,
      color: this.currentColor,
      bounces: 0,
      trail: [],
    };

    this.currentColor = this.nextColor;
    this.nextColor = this.pickNextColor();
    this.shotsFired++;
    this.launchRecoil = 1.0;

    const maxTimer = DIFFICULTY_CONFIGS[this.difficulty].shotTimerSeconds;
    this.shotTimerRemaining = maxTimer;
    this.lastTimerTickSec = 4;

    this.audio.playLaunch();
    this.spawnSteamPuff(
      LAUNCHER_X + Math.cos(angle) * 38,
      LAUNCHER_Y + Math.sin(angle) * 38,
      5
    );
    this.emitHud();
    return true;
  }

  public getAimPreview() {
    const maxBounces = DIFFICULTY_CONFIGS[this.difficulty].maxAimBounces;
    return computeAimPreview(
      this.aimAngle,
      this.targetCeilingY,
      this.grid,
      this.fulcrums,
      maxBounces
    );
  }

  public getRemainingBubbleCount(): number {
    let total = this.grid.size;
    for (const f of this.fulcrums) {
      total += f.bubbles.size;
    }
    return total;
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);
    this.elapsedTime += clampedDt;

    // Animate visual ceiling drop smoothly
    const ceilingDiff = this.targetCeilingY - this.visualCeilingY;
    if (Math.abs(ceilingDiff) > 0.25) {
      this.visualCeilingY += ceilingDiff * Math.min(1, clampedDt * 14);
    } else {
      this.visualCeilingY = this.targetCeilingY;
    }

    // Decay recoil & shakes
    if (this.launchRecoil > 0) {
      this.launchRecoil = Math.max(0, this.launchRecoil - clampedDt * 6);
    }
    if (this.ceilingShakeTimer > 0) {
      this.ceilingShakeTimer = Math.max(0, this.ceilingShakeTimer - clampedDt);
    }
    if (this.screenShakeTimer > 0) {
      this.screenShakeTimer = Math.max(0, this.screenShakeTimer - clampedDt);
    }

    // Animate bubble scale-in and rainbow morph flashes
    for (const b of this.grid.values()) {
      if (b.scaleAnim < 1) b.scaleAnim = Math.min(1, b.scaleAnim + clampedDt * 7);
      if (b.morphFlash > 0) b.morphFlash = Math.max(0, b.morphFlash - clampedDt * 2.2);
    }
    for (const f of this.fulcrums) {
      const creaked = stepFulcrumPhysics(f, clampedDt);
      if (creaked && this.status === 'playing') {
        this.audio.playFulcrumCreak();
      }
      for (const b of f.bubbles.values()) {
        if (b.scaleAnim < 1) b.scaleAnim = Math.min(1, b.scaleAnim + clampedDt * 7);
        if (b.morphFlash > 0) b.morphFlash = Math.max(0, b.morphFlash - clampedDt * 2.2);
      }
    }

    // Ambient steam puffs during ceiling warning
    if (this.isCeilingWarning && Math.random() < clampedDt * 4.5) {
      const sx =
        PLAYFIELD_LEFT + 20 + Math.random() * (PLAYFIELD_RIGHT - PLAYFIELD_LEFT - 40);
      this.spawnSteamPuff(sx, this.visualCeilingY - 4, 1);
    }

    // Update falling avalanche bubbles
    for (let i = this.fallingBubbles.length - 1; i >= 0; i--) {
      const fb = this.fallingBubbles[i];
      fb.vy += 1280 * clampedDt;
      fb.x += fb.vx * clampedDt;
      fb.y += fb.vy * clampedDt;
      fb.rotation += fb.vRot * clampedDt;
      if (fb.y > CANVAS_HEIGHT + 50) {
        this.fallingBubbles.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= clampedDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      if (p.kind === 'spark' || p.kind === 'shard') {
        p.vy += 420 * clampedDt;
      } else if (p.kind === 'steam') {
        p.radius += clampedDt * 18;
      }
    }

    // Update floating score texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= clampedDt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * clampedDt;
    }

    if (this.status !== 'playing') {
      return;
    }

    // Shot timer countdown when awaiting player shot
    if (!this.projectile) {
      this.shotTimerRemaining -= clampedDt;
      const ceilSec = Math.ceil(this.shotTimerRemaining);
      if (ceilSec <= 3 && ceilSec >= 1 && ceilSec < this.lastTimerTickSec) {
        this.lastTimerTickSec = ceilSec;
        this.audio.playTimerWarningTick();
      }
      if (this.shotTimerRemaining <= 0) {
        this.fire();
      }
    } else {
      this.stepProjectile(clampedDt);
    }

    this.updateDangerLevel();
  }

  private stepProjectile(dt: number): void {
    const proj = this.projectile;
    if (!proj) return;

    const totalDist = Math.hypot(proj.vx * dt, proj.vy * dt);
    const subSteps = Math.max(1, Math.ceil(totalDist / 4));
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      const prevX = proj.x;
      const prevY = proj.y;
      proj.x += proj.vx * subDt;
      proj.y += proj.vy * subDt;

      // Wall bounce check
      if (applyWallBounce(proj)) {
        proj.bounces++;
        this.audio.playWallBounce();
        this.spawnSparkBurst(proj.x, proj.y, '#f5d08a', 6);
      }

      const hit = detectCollision(
        proj.x,
        proj.y,
        this.targetCeilingY,
        this.grid,
        this.fulcrums
      );

      if (hit) {
        this.resolveProjectileHit(proj, prevX, prevY, hit);
        return;
      }

      // Safety fallback if projectile somehow escapes screen
      if (proj.y < -60 || proj.y > CANVAS_HEIGHT + 60) {
        this.projectile = null;
        return;
      }
    }

    proj.trail.push({ x: proj.x, y: proj.y });
    if (proj.trail.length > 12) {
      proj.trail.shift();
    }
  }

  private resolveProjectileHit(
    proj: Projectile,
    prevX: number,
    prevY: number,
    hit: NonNullable<ReturnType<typeof detectCollision>>
  ): void {
    this.projectile = null;
    this.lastAvalanche = 0;

    // Check if any directly struck bubble is a Star Bubble!
    if (hit.kind === 'grid') {
      const starHit =
        hit.bubble.special === 'star'
          ? hit.bubble
          : hit.allTouched.find((b) => b.special === 'star');
      if (starHit) {
        const starPos = gridToWorld(starHit.row, starHit.col, this.targetCeilingY);
        this.triggerStarExplosion(proj.color, starPos.x, starPos.y, {
          kind: 'grid',
          row: starHit.row,
          col: starHit.col,
        });
        this.afterShotResolved();
        return;
      }
    } else if (hit.kind === 'fulcrum' && hit.hit.kind === 'bubble') {
      if (hit.hit.bubble.special === 'star') {
        const starPos = fulcrumBubbleWorldPos(
          hit.fulcrum,
          hit.hit.bubble.localRow,
          hit.hit.bubble.localCol
        );
        this.triggerStarExplosion(proj.color, starPos.x, starPos.y, {
          kind: 'fulcrum',
          fulcrum: hit.fulcrum,
          localRow: hit.hit.bubble.localRow,
          localCol: hit.hit.bubble.localCol,
        });
        this.afterShotResolved();
        return;
      }
    }

    // Handle Fulcrum placement
    if (hit.kind === 'fulcrum') {
      const snap = findNearestFulcrumSnap(hit.fulcrum, prevX, prevY);
      if (snap) {
        this.placeOnFulcrum(hit.fulcrum, snap.localRow, snap.localCol, proj.color);
        this.afterShotResolved();
        return;
      }
      // If fulcrum was flush against wall and had no valid slot, snap to main grid
    }

    // Standard Main Hex Grid placement
    const snapCell = findNearestSnapCell(
      prevX,
      prevY,
      this.targetCeilingY,
      this.grid
    );
    const placed: GridBubble = {
      id: this.nextBubbleId++,
      row: snapCell.row,
      col: snapCell.col,
      color: proj.color,
      special: 'normal',
      scaleAnim: 0.35,
      morphFlash: 0,
      shimmerPhase: 0,
    };
    this.grid.set(cellKey(snapCell.row, snapCell.col), placed);

    const cluster = findColorCluster(this.grid, snapCell.row, snapCell.col);
    if (cluster.length >= 3) {
      this.comboCount++;
      this.popGridCluster(cluster, proj.color);
      this.dropFloatingGridBubbles();
    } else {
      this.comboCount = 0;
      this.audio.playSnap();
    }

    this.afterShotResolved();
  }

  private placeOnFulcrum(
    fulcrum: FulcrumState,
    localRow: number,
    localCol: number,
    color: BubbleColor
  ): void {
    const placed: FulcrumBubble = {
      id: this.nextBubbleId++,
      localRow,
      localCol,
      color,
      special: 'normal',
      scaleAnim: 0.35,
      morphFlash: 0,
      shimmerPhase: 0,
    };
    fulcrum.bubbles.set(fulcrumKey(localRow, localCol), placed);

    const cluster = findFulcrumColorCluster(fulcrum, localRow, localCol);
    if (cluster.length >= 3) {
      this.comboCount++;
      this.popFulcrumCluster(fulcrum, cluster, color);
      this.dropFloatingFulcrumBubbles(fulcrum);
    } else {
      this.comboCount = 0;
      this.audio.playSnap();
    }

    recomputeFulcrumBalance(fulcrum);
  }

  private popGridCluster(cluster: GridBubble[], color: BubbleColor): void {
    const poppedCoords: Array<{ row: number; col: number }> = [];
    let sumX = 0;
    let sumY = 0;

    for (const b of cluster) {
      this.grid.delete(cellKey(b.row, b.col));
      poppedCoords.push({ row: b.row, col: b.col });
      const pos = gridToWorld(b.row, b.col, this.targetCeilingY);
      sumX += pos.x;
      sumY += pos.y;
      this.spawnPopEffect(pos.x, pos.y, COLOR_PALETTE[color].base);
    }

    // Transform adjacent Rainbow bubbles!
    const rainbows = findAdjacentRainbowBubbles(this.grid, poppedCoords);
    if (rainbows.length > 0) {
      this.audio.playRainbowMorph();
      for (const rb of rainbows) {
        rb.special = 'normal';
        rb.color = color;
        rb.morphFlash = 1.0;
        const pos = gridToWorld(rb.row, rb.col, this.targetCeilingY);
        this.spawnSparkBurst(pos.x, pos.y, COLOR_PALETTE[color].light, 12);
        this.addFloatingText(pos.x, pos.y - 12, 'MORPH!', COLOR_PALETTE[color].light, 0.9);
      }
    }

    const mult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const comboBonus = 1 + (this.comboCount - 1) * 0.25;
    const points = Math.round(cluster.length * 100 * comboBonus * mult);
    this.addScore(points);

    const cx = sumX / cluster.length;
    const cy = sumY / cluster.length;
    const label =
      this.comboCount > 1 ? `+${points} (${this.comboCount}x!)` : `+${points}`;
    this.addFloatingText(cx, cy, label, COLOR_PALETTE[color].light, 1.05);
    this.audio.playPop(cluster.length, this.comboCount);
  }

  private popFulcrumCluster(
    fulcrum: FulcrumState,
    cluster: FulcrumBubble[],
    color: BubbleColor
  ): void {
    const poppedCoords: Array<{ localRow: number; localCol: number }> = [];
    let sumX = 0;
    let sumY = 0;

    for (const b of cluster) {
      fulcrum.bubbles.delete(fulcrumKey(b.localRow, b.localCol));
      poppedCoords.push({ localRow: b.localRow, localCol: b.localCol });
      const pos = fulcrumBubbleWorldPos(fulcrum, b.localRow, b.localCol);
      sumX += pos.x;
      sumY += pos.y;
      this.spawnPopEffect(pos.x, pos.y, COLOR_PALETTE[color].base);
    }

    // Transform adjacent Rainbow bubbles on this fulcrum!
    const rainbows = findAdjacentFulcrumRainbows(fulcrum, poppedCoords);
    if (rainbows.length > 0) {
      this.audio.playRainbowMorph();
      for (const rb of rainbows) {
        rb.special = 'normal';
        rb.color = color;
        rb.morphFlash = 1.0;
        const pos = fulcrumBubbleWorldPos(fulcrum, rb.localRow, rb.localCol);
        this.spawnSparkBurst(pos.x, pos.y, COLOR_PALETTE[color].light, 12);
        this.addFloatingText(pos.x, pos.y - 12, 'MORPH!', COLOR_PALETTE[color].light, 0.9);
      }
    }

    const mult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const comboBonus = 1 + (this.comboCount - 1) * 0.25;
    const points = Math.round(cluster.length * 100 * comboBonus * mult);
    this.addScore(points);

    const cx = sumX / cluster.length;
    const cy = sumY / cluster.length;
    this.addFloatingText(cx, cy, `+${points}`, COLOR_PALETTE[color].light, 1.05);
    this.audio.playPop(cluster.length, this.comboCount);
  }

  /**
   * Star Bubble: pops itself and EVERY bubble on the screen matching `struckColor`,
   * transforms adjacent Rainbow bubbles, and triggers avalanches on grid & fulcrums!
   */
  private triggerStarExplosion(
    struckColor: BubbleColor,
    starX: number,
    starY: number,
    starSource:
      | { kind: 'grid'; row: number; col: number }
      | { kind: 'fulcrum'; fulcrum: FulcrumState; localRow: number; localCol: number }
  ): void {
    this.comboCount++;
    this.audio.playStarTrigger();
    this.triggerScreenShake(0.24, 6);

    // Remove the Star bubble itself
    const poppedGridCoords: Array<{ row: number; col: number }> = [];
    const poppedFulcrumCoords = new Map<
      FulcrumState,
      Array<{ localRow: number; localCol: number }>
    >();

    if (starSource.kind === 'grid') {
      this.grid.delete(cellKey(starSource.row, starSource.col));
      poppedGridCoords.push({ row: starSource.row, col: starSource.col });
    } else {
      starSource.fulcrum.bubbles.delete(
        fulcrumKey(starSource.localRow, starSource.localCol)
      );
      poppedFulcrumCoords.set(starSource.fulcrum, [
        { localRow: starSource.localRow, localCol: starSource.localCol },
      ]);
    }
    this.spawnPopEffect(starX, starY, '#fde047');

    let poppedCount = 1;

    // Pop all matching-color bubbles in main grid
    const gridToPop: GridBubble[] = [];
    for (const b of this.grid.values()) {
      if (b.special === 'normal' && b.color === struckColor) {
        gridToPop.push(b);
      }
    }
    for (const b of gridToPop) {
      this.grid.delete(cellKey(b.row, b.col));
      poppedGridCoords.push({ row: b.row, col: b.col });
      const pos = gridToWorld(b.row, b.col, this.targetCeilingY);
      this.spawnStarBeam(starX, starY, pos.x, pos.y);
      this.spawnPopEffect(pos.x, pos.y, COLOR_PALETTE[struckColor].base);
      poppedCount++;
    }

    // Pop all matching-color bubbles across all fulcrums
    for (const f of this.fulcrums) {
      const fToPop: FulcrumBubble[] = [];
      for (const b of f.bubbles.values()) {
        if (b.special === 'normal' && b.color === struckColor) {
          fToPop.push(b);
        }
      }
      const coords = poppedFulcrumCoords.get(f) ?? [];
      for (const b of fToPop) {
        f.bubbles.delete(fulcrumKey(b.localRow, b.localCol));
        coords.push({ localRow: b.localRow, localCol: b.localCol });
        const pos = fulcrumBubbleWorldPos(f, b.localRow, b.localCol);
        this.spawnStarBeam(starX, starY, pos.x, pos.y);
        this.spawnPopEffect(pos.x, pos.y, COLOR_PALETTE[struckColor].base);
        poppedCount++;
      }
      if (coords.length > 0) {
        poppedFulcrumCoords.set(f, coords);
      }
    }

    // Transform adjacent Rainbow bubbles on main grid and fulcrums
    const gridRainbows = findAdjacentRainbowBubbles(this.grid, poppedGridCoords);
    let anyMorphed = false;
    for (const rb of gridRainbows) {
      rb.special = 'normal';
      rb.color = struckColor;
      rb.morphFlash = 1.0;
      anyMorphed = true;
      const pos = gridToWorld(rb.row, rb.col, this.targetCeilingY);
      this.spawnSparkBurst(pos.x, pos.y, COLOR_PALETTE[struckColor].light, 10);
    }
    for (const [f, coords] of poppedFulcrumCoords.entries()) {
      const fRainbows = findAdjacentFulcrumRainbows(f, coords);
      for (const rb of fRainbows) {
        rb.special = 'normal';
        rb.color = struckColor;
        rb.morphFlash = 1.0;
        anyMorphed = true;
        const pos = fulcrumBubbleWorldPos(f, rb.localRow, rb.localCol);
        this.spawnSparkBurst(pos.x, pos.y, COLOR_PALETTE[struckColor].light, 10);
      }
    }
    if (anyMorphed) {
      this.audio.playRainbowMorph();
    }

    const mult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const points = Math.round(poppedCount * 150 * mult);
    this.addScore(points);
    this.addFloatingText(starX, starY - 14, `STAR NOVA! +${points}`, '#fef08a', 1.25);

    // Trigger avalanches everywhere
    this.dropFloatingGridBubbles();
    for (const f of this.fulcrums) {
      this.dropFloatingFulcrumBubbles(f);
      recomputeFulcrumBalance(f);
    }
  }

  private dropFloatingGridBubbles(): void {
    const floating = findFloatingBubbles(this.grid);
    if (floating.length === 0) return;

    let sumX = 0;
    let sumY = 0;
    for (const b of floating) {
      this.grid.delete(cellKey(b.row, b.col));
      const pos = gridToWorld(b.row, b.col, this.targetCeilingY);
      sumX += pos.x;
      sumY += pos.y;
      this.fallingBubbles.push({
        x: pos.x,
        y: pos.y,
        vx: (Math.random() - 0.5) * 140,
        vy: -80 - Math.random() * 90,
        color: b.color,
        special: b.special,
        rotation: 0,
        vRot: (Math.random() - 0.5) * 7,
        alpha: 1,
      });
    }

    this.awardAvalanchePoints(floating.length, sumX / floating.length, sumY / floating.length);
  }

  private dropFloatingFulcrumBubbles(fulcrum: FulcrumState): void {
    const floating = findFloatingFulcrumBubbles(fulcrum);
    if (floating.length === 0) return;

    let sumX = 0;
    let sumY = 0;
    for (const b of floating) {
      fulcrum.bubbles.delete(fulcrumKey(b.localRow, b.localCol));
      const pos = fulcrumBubbleWorldPos(fulcrum, b.localRow, b.localCol);
      sumX += pos.x;
      sumY += pos.y;
      this.fallingBubbles.push({
        x: pos.x,
        y: pos.y,
        vx: (Math.random() - 0.5) * 150,
        vy: -70 - Math.random() * 90,
        color: b.color,
        special: b.special,
        rotation: 0,
        vRot: (Math.random() - 0.5) * 8,
        alpha: 1,
      });
    }

    this.awardAvalanchePoints(floating.length, sumX / floating.length, sumY / floating.length);
  }

  private awardAvalanchePoints(count: number, cx: number, cy: number): void {
    this.lastAvalanche += count;
    const mult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    // Significantly higher bonus than regular popping (quadratic cascade bonus!)
    const base = count * 250 + Math.round((count * (count - 1)) / 2) * 80;
    const points = Math.round(base * mult);
    this.addScore(points);
    this.audio.playAvalanche(count);
    this.addFloatingText(
      cx,
      cy + 14,
      `AVALANCHE x${count}! +${points}`,
      '#fcd34d',
      1.2
    );
  }

  private afterShotResolved(): void {
    // 1. Check win first (every bubble popped or dropped!)
    if (this.getRemainingBubbleCount() === 0) {
      this.handleStageWin();
      return;
    }

    // 2. Refresh queued colors so we never hold a color gone from the board
    this.refreshQueuedColors();

    // 3. Apply Ceiling Drop pressure
    this.shotsSinceDrop++;
    if (this.shotsSinceDrop >= this.shotsPerDrop) {
      this.shotsSinceDrop = 0;
      this.triggerCeilingDrop();
    } else if (this.shotsUntilDrop === 1) {
      this.ceilingShakeTimer = 0.5;
    }

    // 4. Check dead line breach
    if (this.checkDeadLineBreach()) {
      this.handleStageLose();
      return;
    }

    this.updateDangerLevel();
    this.emitHud();
  }

  public triggerCeilingDrop(): void {
    this.ceilingDrops++;
    this.targetCeilingY = BASE_CEILING_Y + this.ceilingDrops * ROW_HEIGHT;
    this.ceilingShakeTimer = 0.35;
    this.triggerScreenShake(0.22, 5);
    this.audio.playCeilingDrop();

    // Steam blast along ceiling piston
    for (let x = PLAYFIELD_LEFT + 28; x < PLAYFIELD_RIGHT - 20; x += 56) {
      this.spawnSteamPuff(x, this.targetCeilingY - 6, 3);
    }
  }

  public checkDeadLineBreach(): boolean {
    // Check ceiling-grid bubbles at resting ceiling position
    for (const b of this.grid.values()) {
      const pos = gridToWorld(b.row, b.col, this.targetCeilingY);
      if (pos.y + BUBBLE_RADIUS > DEAD_LINE_Y) {
        return true;
      }
    }
    // Check fulcrum bubbles at their resting target angle
    for (const f of this.fulcrums) {
      for (const b of f.bubbles.values()) {
        const pos = fulcrumBubbleWorldPos(f, b.localRow, b.localCol, f.targetAngle);
        if (pos.y + BUBBLE_RADIUS > DEAD_LINE_Y) {
          return true;
        }
      }
    }
    return false;
  }

  private updateDangerLevel(): void {
    let lowestBottom = 0;
    for (const b of this.grid.values()) {
      const pos = gridToWorld(b.row, b.col, this.visualCeilingY);
      lowestBottom = Math.max(lowestBottom, pos.y + BUBBLE_RADIUS);
    }
    for (const f of this.fulcrums) {
      for (const b of f.bubbles.values()) {
        const pos = fulcrumBubbleWorldPos(f, b.localRow, b.localCol);
        lowestBottom = Math.max(lowestBottom, pos.y + BUBBLE_RADIUS);
      }
    }
    const margin = DEAD_LINE_Y - lowestBottom;
    this.dangerLevel = Math.max(0, Math.min(1, 1 - margin / (ROW_HEIGHT * 2.8)));
  }

  private handleStageWin(): void {
    this.status = 'won';
    const par = this.currentLevel.parShots;
    const mult = DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier;
    const clearBonus = Math.round(
      (1000 + Math.max(0, par - this.shotsFired) * 150) * mult
    );
    this.addScore(clearBonus);

    if (this.shotsFired <= par) {
      this.starsEarned = 3;
    } else if (this.shotsFired <= Math.ceil(par * 1.45)) {
      this.starsEarned = 2;
    } else {
      this.starsEarned = 1;
    }

    const levelId = this.currentLevel.id;
    const prevStars = this.stageStars[levelId] ?? 0;
    if (this.starsEarned > prevStars) {
      this.stageStars[levelId] = this.starsEarned;
      this.savePersistence();
    }

    this.audio.playWin();
    this.emitHud();
  }

  private handleStageLose(): void {
    this.status = 'lost';
    this.triggerScreenShake(0.35, 8);
    this.audio.playLose();
    this.emitHud();
  }

  private getAvailableBoardColors(): BubbleColor[] {
    const present = new Set<BubbleColor>();
    for (const b of this.grid.values()) {
      if (b.special === 'normal' && b.color) {
        present.add(b.color);
      }
    }
    for (const f of this.fulcrums) {
      for (const b of f.bubbles.values()) {
        if (b.special === 'normal' && b.color) {
          present.add(b.color);
        }
      }
    }
    if (present.size > 0) {
      return Array.from(present);
    }
    return this.currentLevel.colors.length > 0
      ? [...this.currentLevel.colors]
      : [...ALL_COLORS.slice(0, 4)];
  }

  private pickNextColor(avoid?: BubbleColor): BubbleColor {
    const pool = this.getAvailableBoardColors();
    if (pool.length > 1 && avoid && Math.random() < 0.45) {
      const filtered = pool.filter((c) => c !== avoid);
      return filtered[Math.floor(Math.random() * filtered.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private refreshQueuedColors(): void {
    const pool = this.getAvailableBoardColors();
    if (!pool.includes(this.currentColor)) {
      this.currentColor = this.pickNextColor();
    }
    if (!pool.includes(this.nextColor)) {
      this.nextColor = this.pickNextColor(this.currentColor);
    }
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.savePersistence();
    }
  }

  private triggerScreenShake(duration: number, intensity: number): void {
    this.screenShakeTimer = Math.max(this.screenShakeTimer, duration);
    this.screenShakeIntensity = Math.max(this.screenShakeIntensity, intensity);
  }

  private spawnPopEffect(x: number, y: number, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      radius: BUBBLE_RADIUS * 0.7,
      color,
      life: 0.24,
      maxLife: 0.24,
      kind: 'ring',
    });
    this.spawnSparkBurst(x, y, color, 8);
  }

  private spawnSparkBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 85 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        radius: 2.5 + Math.random() * 3.5,
        color,
        life: 0.35 + Math.random() * 0.22,
        maxLife: 0.55,
        kind: 'spark',
      });
    }
  }

  private spawnSteamPuff(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 32,
        vy: -25 - Math.random() * 35,
        radius: 6 + Math.random() * 5,
        color: '#e2e8f0',
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.65,
        kind: 'steam',
      });
    }
  }

  private spawnStarBeam(x1: number, y1: number, x2: number, y2: number): void {
    this.particles.push({
      x: x1,
      y: y1,
      vx: 0,
      vy: 0,
      radius: 4,
      color: '#fde047',
      life: 0.36,
      maxLife: 0.36,
      kind: 'starbeam',
      targetX: x2,
      targetY: y2,
    });
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    const clampedX = Math.max(PLAYFIELD_LEFT + 60, Math.min(PLAYFIELD_RIGHT - 60, x));
    this.floatingTexts.push({
      x: clampedX,
      y,
      vy: -42,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
      scale,
    });
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      status: this.status,
      stageIndex: this.stageIndex,
      stageCount: LEVELS.length,
      stageName: this.currentLevel.name,
      stageSubtitle: this.currentLevel.subtitle,
      score: this.score,
      bestScore: this.bestScore,
      shotsFired: this.shotsFired,
      shotsUntilDrop: this.shotsUntilDrop,
      shotsPerDrop: this.shotsPerDrop,
      ceilingDrops: this.ceilingDrops,
      shotTimerRemaining: Math.max(0, this.shotTimerRemaining),
      shotTimerMax: DIFFICULTY_CONFIGS[this.difficulty].shotTimerSeconds,
      remainingBubbles: this.getRemainingBubbleCount(),
      comboCount: this.comboCount,
      lastAvalanche: this.lastAvalanche,
      difficulty: this.difficulty,
      muted: this.audio.isMuted(),
      starsEarned: this.starsEarned,
      activeFeatures: this.currentLevel.features,
      stageStars: { ...this.stageStars },
    };
  }

  public emitHud(): void {
    if (this.onHudChange) {
      this.onHudChange(this.getHudSnapshot());
    }
  }

  private loadPersistence(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const best = Number(window.localStorage.getItem(STORAGE_BEST_KEY) || '0');
      if (!Number.isNaN(best) && best > 0) this.bestScore = best;
      const starsRaw = window.localStorage.getItem(STORAGE_STARS_KEY);
      if (starsRaw) {
        const parsed = JSON.parse(starsRaw) as Record<number, number>;
        if (parsed && typeof parsed === 'object') {
          this.stageStars = parsed;
        }
      }
    } catch {
      // Ignore storage quota/privacy errors
    }
  }

  private savePersistence(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      window.localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify(this.stageStars));
    } catch {
      // Ignore storage errors
    }
  }
}
