import { GameEngine } from './engine';
import { fulcrumBubbleWorldPos } from './fulcrum';
import { gridToWorld } from './hexGrid';
import {
  BUBBLE_RADIUS,
  BubbleColor,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLOR_PALETTE,
  DEAD_LINE_Y,
  DIFFICULTY_CONFIGS,
  FulcrumState,
  LAUNCHER_X,
  LAUNCHER_Y,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  PLAYFIELD_WIDTH,
  SpecialType,
  TOP_FRAME_HEIGHT,
  WALL_THICKNESS,
} from './types';

export class SteampunkRenderer {
  public render(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.save();

    // Screen shake transform
    if (engine.screenShakeTimer > 0) {
      const mag = engine.screenShakeIntensity * (engine.screenShakeTimer / 0.3);
      const sx = (Math.random() - 0.5) * mag * 2;
      const sy = (Math.random() - 0.5) * mag * 2;
      ctx.translate(sx, sy);
    }

    this.drawWellBackdrop(ctx, engine);
    this.drawCeilingStructure(ctx, engine);
    this.drawDeadLine(ctx, engine);
    this.drawAimTrajectory(ctx, engine);

    // Fulcrum suspension chains, beams, and attached bubbles
    for (const fulcrum of engine.fulcrums) {
      this.drawFulcrum(ctx, fulcrum, engine);
    }

    // Main ceiling-grid bubbles
    const ceilingShakeX = this.getCeilingShakeX(engine);
    for (const b of engine.grid.values()) {
      const pos = gridToWorld(b.row, b.col, engine.visualCeilingY);
      this.drawBubble(
        ctx,
        pos.x + ceilingShakeX,
        pos.y,
        BUBBLE_RADIUS * b.scaleAnim,
        b.color,
        b.special,
        engine.elapsedTime + b.shimmerPhase,
        b.morphFlash
      );
    }

    // Falling avalanche bubbles
    for (const fb of engine.fallingBubbles) {
      ctx.save();
      ctx.translate(fb.x, fb.y);
      ctx.rotate(fb.rotation);
      this.drawBubble(
        ctx,
        0,
        0,
        BUBBLE_RADIUS,
        fb.color,
        fb.special,
        engine.elapsedTime,
        0
      );
      ctx.restore();
    }

    // Active flying projectile + glowing trail
    if (engine.projectile) {
      const p = engine.projectile;
      const pal = COLOR_PALETTE[p.color];
      for (let i = 0; i < p.trail.length; i++) {
        const pt = p.trail[i];
        const ratio = (i + 1) / p.trail.length;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, BUBBLE_RADIUS * 0.48 * ratio, 0, Math.PI * 2);
        ctx.fillStyle = pal.glow;
        ctx.globalAlpha = ratio * 0.35;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.drawBubble(
        ctx,
        p.x,
        p.y,
        BUBBLE_RADIUS,
        p.color,
        'normal',
        engine.elapsedTime,
        0
      );
    }

    // Steampunk launcher assembly (dark wood + brass fixtures + next queue)
    this.drawSteampunkLauncher(ctx, engine);

    // Side & top riveted walls on top so bubbles never bleed over frame
    this.drawFrameWalls(ctx, engine);

    // Particles & star beams
    this.drawParticles(ctx, engine);

    // Floating score popups
    this.drawFloatingTexts(ctx, engine);

    ctx.restore();
  }

  private getCeilingShakeX(engine: GameEngine): number {
    if (engine.ceilingShakeTimer > 0) {
      return Math.sin(engine.elapsedTime * 55) * 3.5;
    }
    if (engine.isCeilingWarning) {
      return Math.sin(engine.elapsedTime * 32) * 1.4;
    }
    return 0;
  }

  private drawWellBackdrop(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    // Rich dark workshop slate/mahogany interior gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    bgGrad.addColorStop(0, '#141118');
    bgGrad.addColorStop(0.55, '#1d161b');
    bgGrad.addColorStop(1, '#261812');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle warm lantern glow behind the playfield center
    const glow = ctx.createRadialGradient(
      LAUNCHER_X,
      300,
      20,
      LAUNCHER_X,
      320,
      280
    );
    glow.addColorStop(0, 'rgba(217, 145, 58, 0.11)');
    glow.addColorStop(0.6, 'rgba(138, 78, 28, 0.05)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(PLAYFIELD_LEFT, 0, PLAYFIELD_WIDTH, CANVAS_HEIGHT);

    // Subtle background brass blueprint gears (slow ambient rotation)
    ctx.save();
    ctx.beginPath();
    ctx.rect(PLAYFIELD_LEFT, TOP_FRAME_HEIGHT, PLAYFIELD_WIDTH, CANVAS_HEIGHT - TOP_FRAME_HEIGHT);
    ctx.clip();

    ctx.globalAlpha = 0.08;
    this.drawGear(ctx, PLAYFIELD_LEFT + 62, 230, 56, 12, engine.elapsedTime * 0.18, '#d4a353');
    this.drawGear(ctx, PLAYFIELD_RIGHT - 54, 410, 68, 14, -engine.elapsedTime * 0.14, '#c48b3b');
    this.drawGear(ctx, PLAYFIELD_LEFT + 90, 495, 38, 9, engine.elapsedTime * 0.25, '#d4a353');

    // Faint vertical brass drafting rules
    ctx.globalAlpha = 0.045;
    ctx.strokeStyle = '#e5b869';
    ctx.lineWidth = 1;
    for (let x = PLAYFIELD_LEFT + 48; x < PLAYFIELD_RIGHT; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, TOP_FRAME_HEIGHT);
      ctx.lineTo(x, DEAD_LINE_Y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCeilingStructure(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const cy = engine.visualCeilingY;
    const shakeX = this.getCeilingShakeX(engine);

    ctx.save();
    ctx.beginPath();
    ctx.rect(PLAYFIELD_LEFT, TOP_FRAME_HEIGHT, PLAYFIELD_WIDTH, CANVAS_HEIGHT);
    ctx.clip();

    // Hydraulic brass pistons above the ceiling plate
    if (cy > TOP_FRAME_HEIGHT + 2) {
      const pistonXs = [PLAYFIELD_LEFT + 68, LAUNCHER_X, PLAYFIELD_RIGHT - 68];
      for (const px of pistonXs) {
        // Outer brass sleeve
        const rodGrad = ctx.createLinearGradient(px - 10, 0, px + 10, 0);
        rodGrad.addColorStop(0, '#5a3a18');
        rodGrad.addColorStop(0.4, '#e0b364');
        rodGrad.addColorStop(0.7, '#9a6827');
        rodGrad.addColorStop(1, '#462a10');
        ctx.fillStyle = rodGrad;
        ctx.fillRect(px - 9 + shakeX * 0.5, TOP_FRAME_HEIGHT, 18, cy - TOP_FRAME_HEIGHT);

        // Threaded screw grooves
        ctx.strokeStyle = 'rgba(35, 18, 6, 0.55)';
        ctx.lineWidth = 1.5;
        for (let ty = TOP_FRAME_HEIGHT + 6; ty < cy - 6; ty += 8) {
          ctx.beginPath();
          ctx.moveTo(px - 9 + shakeX * 0.5, ty);
          ctx.lineTo(px + 9 + shakeX * 0.5, ty + 2);
          ctx.stroke();
        }
      }

      // Dark mechanical cavern behind pistons
      ctx.fillStyle = 'rgba(10, 7, 10, 0.58)';
      ctx.fillRect(PLAYFIELD_LEFT, TOP_FRAME_HEIGHT, PLAYFIELD_WIDTH, Math.max(0, cy - TOP_FRAME_HEIGHT - 14));
    }

    // Heavy riveted iron & brass ceiling crusher plate
    const plateH = 16;
    const plateY = cy - plateH;
    const plateGrad = ctx.createLinearGradient(0, plateY, 0, cy);
    plateGrad.addColorStop(0, '#4e3927');
    plateGrad.addColorStop(0.35, '#8f6737');
    plateGrad.addColorStop(0.7, '#5c3f21');
    plateGrad.addColorStop(1, '#2d1c0d');
    ctx.fillStyle = plateGrad;
    ctx.fillRect(PLAYFIELD_LEFT + shakeX, plateY, PLAYFIELD_WIDTH, plateH);

    // Bottom gleaming brass lip
    ctx.fillStyle = engine.isCeilingWarning ? '#f59e0b' : '#d6a456';
    ctx.fillRect(PLAYFIELD_LEFT + shakeX, cy - 3, PLAYFIELD_WIDTH, 3);

    // Rivets & pressure warning lamps along the ceiling bar
    for (let rx = PLAYFIELD_LEFT + 20; rx <= PLAYFIELD_RIGHT - 20; rx += 34) {
      const isLamp = Math.abs(rx - LAUNCHER_X) < 120 && Math.floor(rx / 34) % 2 === 0;
      ctx.beginPath();
      ctx.arc(rx + shakeX, plateY + 7, isLamp ? 3.8 : 2.8, 0, Math.PI * 2);
      if (isLamp && engine.isCeilingWarning) {
        const pulse = 0.55 + 0.45 * Math.sin(engine.elapsedTime * 14);
        ctx.fillStyle = `rgba(255, 82, 52, ${pulse})`;
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = '#e5be79';
        ctx.fill();
        ctx.strokeStyle = '#3b240f';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawDeadLine(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const pulse = 0.5 + 0.5 * Math.sin(engine.elapsedTime * (4 + engine.dangerLevel * 10));
    const intensity = 0.42 + engine.dangerLevel * 0.58 * pulse;

    ctx.save();
    // Danger aura band above the dead line when close to losing
    if (engine.dangerLevel > 0.15) {
      const warnGrad = ctx.createLinearGradient(0, DEAD_LINE_Y - 46, 0, DEAD_LINE_Y);
      warnGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      warnGrad.addColorStop(1, `rgba(220, 38, 38, ${engine.dangerLevel * 0.28 * pulse})`);
      ctx.fillStyle = warnGrad;
      ctx.fillRect(PLAYFIELD_LEFT, DEAD_LINE_Y - 46, PLAYFIELD_WIDTH, 46);
    }

    // Dashed brass-crimson hazard beam
    ctx.strokeStyle = `rgba(248, 113, 113, ${intensity})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.moveTo(PLAYFIELD_LEFT + 6, DEAD_LINE_Y);
    ctx.lineTo(PLAYFIELD_RIGHT - 6, DEAD_LINE_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Brass emitter nozzles on left & right walls
    for (const ex of [PLAYFIELD_LEFT, PLAYFIELD_RIGHT]) {
      const dir = ex === PLAYFIELD_LEFT ? 1 : -1;
      ctx.fillStyle = '#b4823d';
      ctx.beginPath();
      ctx.moveTo(ex, DEAD_LINE_Y - 6);
      ctx.lineTo(ex + dir * 10, DEAD_LINE_Y - 3);
      ctx.lineTo(ex + dir * 10, DEAD_LINE_Y + 3);
      ctx.lineTo(ex, DEAD_LINE_Y + 6);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ex + dir * 8, DEAD_LINE_Y, 3, 0, Math.PI * 2);
      ctx.fillStyle = engine.dangerLevel > 0.2 ? '#ff4d4d' : '#fb923c';
      ctx.fill();
    }

    // Subtle "DEAD LINE" engraved label
    ctx.font = '700 9px Georgia, serif';
    ctx.fillStyle = `rgba(252, 165, 165, ${0.42 + engine.dangerLevel * 0.5})`;
    ctx.textAlign = 'right';
    ctx.fillText('DEAD LINE', PLAYFIELD_RIGHT - 14, DEAD_LINE_Y - 6);
    ctx.restore();
  }

  private drawAimTrajectory(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.status !== 'playing' || engine.projectile !== null) return;

    const preview = engine.getAimPreview();
    const pts = preview.points;
    if (pts.length < 2) return;

    const pal = COLOR_PALETTE[engine.currentColor];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 8]);
    ctx.lineDashOffset = -engine.elapsedTime * 38;
    ctx.stroke();
    ctx.setLineDash([]);

    // Brass target reticle at predicted hit point
    const hp = preview.hitPoint;
    ctx.beginPath();
    ctx.arc(hp.x, hp.y, 8, 0, Math.PI * 2);
    ctx.strokeStyle = pal.light;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.72;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hp.x, hp.y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.restore();
  }

  private drawFulcrum(
    ctx: CanvasRenderingContext2D,
    fulcrum: FulcrumState,
    engine: GameEngine
  ): void {
    ctx.save();

    // Vertical brass suspension rod & pulley cable mounting to backdrop
    const rodGrad = ctx.createLinearGradient(
      fulcrum.pivotX - 4,
      0,
      fulcrum.pivotX + 4,
      0
    );
    rodGrad.addColorStop(0, '#4d3216');
    rodGrad.addColorStop(0.5, '#d6a456');
    rodGrad.addColorStop(1, '#3c250e');
    ctx.fillStyle = rodGrad;
    ctx.fillRect(fulcrum.pivotX - 3, TOP_FRAME_HEIGHT, 6, fulcrum.pivotY - TOP_FRAME_HEIGHT);

    // Subtle pulley chain links along rod
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.32)';
    ctx.lineWidth = 1;
    for (let y = TOP_FRAME_HEIGHT + 12; y < fulcrum.pivotY - 14; y += 10) {
      ctx.beginPath();
      ctx.moveTo(fulcrum.pivotX - 3, y);
      ctx.lineTo(fulcrum.pivotX + 3, y + 4);
      ctx.stroke();
    }

    // Rotated mahogany-and-brass balance beam
    ctx.save();
    ctx.translate(fulcrum.pivotX, fulcrum.pivotY);
    ctx.rotate(fulcrum.angle);

    const halfL = fulcrum.beamHalfLength;
    const halfT = fulcrum.beamHalfThickness;

    // Dark walnut wood plank body
    const woodGrad = ctx.createLinearGradient(0, -halfT, 0, halfT);
    woodGrad.addColorStop(0, '#6e3f20');
    woodGrad.addColorStop(0.45, '#4a2611');
    woodGrad.addColorStop(1, '#2a1307');
    ctx.fillStyle = woodGrad;
    this.roundRect(ctx, -halfL, -halfT, halfL * 2, halfT * 2, 5);
    ctx.fill();

    // Brass trim border
    ctx.strokeStyle = '#d4a353';
    ctx.lineWidth = 2.2;
    this.roundRect(ctx, -halfL, -halfT, halfL * 2, halfT * 2, 5);
    ctx.stroke();

    // Brass end-caps with rivets
    for (const side of [-1, 1]) {
      const capX = side === -1 ? -halfL : halfL - 14;
      const capGrad = ctx.createLinearGradient(0, -halfT, 0, halfT);
      capGrad.addColorStop(0, '#f3d085');
      capGrad.addColorStop(0.5, '#b67d2e');
      capGrad.addColorStop(1, '#684313');
      ctx.fillStyle = capGrad;
      ctx.fillRect(capX, -halfT - 1, 14, halfT * 2 + 2);

      ctx.beginPath();
      ctx.arc(capX + 7, 0, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#3b240f';
      ctx.fill();
    }

    // Small brass cradle notches along beam showing attachment slots
    ctx.fillStyle = '#e4bc72';
    for (let c = -fulcrum.armSlots; c <= fulcrum.armSlots - 1; c++) {
      const sx = (c + 0.5) * (BUBBLE_RADIUS * 2);
      ctx.fillRect(sx - 5, -halfT - 2, 10, 2.5);
      ctx.fillRect(sx - 5, halfT - 0.5, 10, 2.5);
    }

    ctx.restore();

    // Central spinning brass pulley cogwheel hub
    this.drawGear(
      ctx,
      fulcrum.pivotX,
      fulcrum.pivotY,
      17,
      8,
      fulcrum.angle * 2,
      '#d4a353'
    );
    const hubGrad = ctx.createRadialGradient(
      fulcrum.pivotX - 3,
      fulcrum.pivotY - 3,
      2,
      fulcrum.pivotX,
      fulcrum.pivotY,
      12
    );
    hubGrad.addColorStop(0, '#fef0c7');
    hubGrad.addColorStop(0.55, '#c68d3a');
    hubGrad.addColorStop(1, '#58340e');
    ctx.beginPath();
    ctx.arc(fulcrum.pivotX, fulcrum.pivotY, 11, 0, Math.PI * 2);
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.strokeStyle = '#3d220a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Center axle bolt
    ctx.beginPath();
    ctx.arc(fulcrum.pivotX, fulcrum.pivotY, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#3a2210';
    ctx.fill();

    // Render all bubbles attached to this fulcrum
    for (const b of fulcrum.bubbles.values()) {
      const pos = fulcrumBubbleWorldPos(fulcrum, b.localRow, b.localCol);
      this.drawBubble(
        ctx,
        pos.x,
        pos.y,
        BUBBLE_RADIUS * b.scaleAnim,
        b.color,
        b.special,
        engine.elapsedTime + b.shimmerPhase,
        b.morphFlash
      );
    }

    ctx.restore();
  }

  private drawSteampunkLauncher(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine
  ): void {
    ctx.save();

    // Dark mahogany carved wood plinth across bottom of playfield
    const plinthY = CANVAS_HEIGHT - 112;
    const woodGrad = ctx.createLinearGradient(0, plinthY, 0, CANVAS_HEIGHT);
    woodGrad.addColorStop(0, '#4c2915');
    woodGrad.addColorStop(0.3, '#361b0c');
    woodGrad.addColorStop(1, '#1e0e06');
    ctx.fillStyle = woodGrad;
    ctx.fillRect(PLAYFIELD_LEFT, plinthY, PLAYFIELD_WIDTH, 112);

    // Wood grain lines on mahogany base
    ctx.strokeStyle = 'rgba(18, 7, 2, 0.35)';
    ctx.lineWidth = 1.5;
    for (let gy = plinthY + 10; gy < CANVAS_HEIGHT; gy += 11) {
      ctx.beginPath();
      ctx.moveTo(PLAYFIELD_LEFT, gy);
      ctx.bezierCurveTo(
        PLAYFIELD_LEFT + 120,
        gy + 3,
        PLAYFIELD_RIGHT - 120,
        gy - 3,
        PLAYFIELD_RIGHT,
        gy
      );
      ctx.stroke();
    }

    // Top beveled brass trim molding on mahogany base
    const trimGrad = ctx.createLinearGradient(0, plinthY - 4, 0, plinthY + 5);
    trimGrad.addColorStop(0, '#f3d188');
    trimGrad.addColorStop(0.5, '#b67d2e');
    trimGrad.addColorStop(1, '#58340e');
    ctx.fillStyle = trimGrad;
    ctx.fillRect(PLAYFIELD_LEFT, plinthY - 3, PLAYFIELD_WIDTH, 7);

    // Meshing brass gears behind the launcher hub that rotate as you aim!
    this.drawGear(
      ctx,
      LAUNCHER_X - 42,
      LAUNCHER_Y + 14,
      28,
      10,
      engine.gearAngle,
      '#c8903c'
    );
    this.drawGear(
      ctx,
      LAUNCHER_X + 42,
      LAUNCHER_Y + 14,
      28,
      10,
      -engine.gearAngle + 0.3,
      '#b67d2e'
    );
    this.drawGear(
      ctx,
      LAUNCHER_X,
      LAUNCHER_Y,
      38,
      12,
      engine.gearAngle * 0.7,
      '#dfb05e'
    );

    // Brass Shot Timer Ring around the launcher hub
    const maxTimer = DIFFICULTY_CONFIGS[engine.difficulty].shotTimerSeconds;
    const timerFrac = Math.max(0, Math.min(1, engine.shotTimerRemaining / maxTimer));
    const urgent = engine.shotTimerRemaining <= 3.1 && engine.status === 'playing';

    ctx.beginPath();
    ctx.arc(LAUNCHER_X, LAUNCHER_Y, 44, -Math.PI, 0);
    ctx.strokeStyle = 'rgba(30, 14, 5, 0.8)';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      LAUNCHER_X,
      LAUNCHER_Y,
      44,
      -Math.PI,
      -Math.PI + Math.PI * timerFrac
    );
    ctx.strokeStyle = urgent ? '#ef4444' : '#f5c663';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Rotating Dark Wood + Brass Directional Pointer Arrow!
    ctx.save();
    ctx.translate(LAUNCHER_X, LAUNCHER_Y);
    ctx.rotate(engine.aimAngle + Math.PI / 2); // local -Y points along aimAngle!

    const recoilY = engine.launchRecoil * 9;
    ctx.translate(0, recoilY);

    // Carved dark mahogany pointer body
    const barrelGrad = ctx.createLinearGradient(-15, 0, 15, 0);
    barrelGrad.addColorStop(0, '#2a1308');
    barrelGrad.addColorStop(0.35, '#68381b');
    barrelGrad.addColorStop(0.65, '#4b2510');
    barrelGrad.addColorStop(1, '#210e05');
    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.moveTo(-14, 16);
    ctx.lineTo(-11, -56);
    ctx.lineTo(11, -56);
    ctx.lineTo(14, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d4a353';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brass clamping rings around the wooden barrel
    for (const ringY of [-28, -46]) {
      const rGrad = ctx.createLinearGradient(-14, 0, 14, 0);
      rGrad.addColorStop(0, '#6a4414');
      rGrad.addColorStop(0.45, '#f5d48a');
      rGrad.addColorStop(0.75, '#b67d2e');
      rGrad.addColorStop(1, '#55350f');
      ctx.fillStyle = rGrad;
      ctx.fillRect(-13, ringY, 26, 6);
    }

    // Polished Brass Directional Arrowhead Pointer at tip
    const tipGrad = ctx.createLinearGradient(-20, -86, 20, -52);
    tipGrad.addColorStop(0, '#fff0be');
    tipGrad.addColorStop(0.4, '#e0ac52');
    tipGrad.addColorStop(1, '#784c16');
    ctx.fillStyle = tipGrad;
    ctx.beginPath();
    ctx.moveTo(0, -88);
    ctx.lineTo(20, -54);
    ctx.lineTo(8, -58);
    ctx.lineTo(0, -48);
    ctx.lineTo(-8, -58);
    ctx.lineTo(-20, -54);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3f240a';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Glowing amber sight gem in arrowhead
    ctx.beginPath();
    ctx.arc(0, -64, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = urgent ? '#ff5555' : '#fef08a';
    ctx.fill();

    ctx.restore();

    // Central dark-wood & brass cradle ring holding the active bubble
    const cradleGrad = ctx.createRadialGradient(
      LAUNCHER_X - 6,
      LAUNCHER_Y - 6,
      8,
      LAUNCHER_X,
      LAUNCHER_Y,
      32
    );
    cradleGrad.addColorStop(0, '#5a3118');
    cradleGrad.addColorStop(0.7, '#2f1609');
    cradleGrad.addColorStop(1, '#1a0b04');
    ctx.beginPath();
    ctx.arc(LAUNCHER_X, LAUNCHER_Y, 31, 0, Math.PI * 2);
    ctx.fillStyle = cradleGrad;
    ctx.fill();
    ctx.strokeStyle = '#e0b05e';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Active bubble in launcher cradle (hidden momentarily right as shot leaves)
    if (engine.projectile === null) {
      this.drawBubble(
        ctx,
        LAUNCHER_X,
        LAUNCHER_Y,
        BUBBLE_RADIUS * 0.96,
        engine.currentColor,
        'normal',
        engine.elapsedTime,
        0
      );
    }

    // Brass rivets on cradle collar
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6 + engine.gearAngle * 0.15;
      const rx = LAUNCHER_X + Math.cos(a) * 31;
      const ry = LAUNCHER_Y + Math.sin(a) * 31;
      ctx.beginPath();
      ctx.arc(rx, ry, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = '#fef0c7';
      ctx.fill();
    }

    // NEXT BUBBLE QUEUE HOPPER (Left brass & mahogany cradle)
    const nextX = PLAYFIELD_LEFT + 66;
    const nextY = LAUNCHER_Y + 12;

    // Connecting brass feed pipe from Next hopper to Launcher
    const pipeGrad = ctx.createLinearGradient(0, nextY - 8, 0, nextY + 8);
    pipeGrad.addColorStop(0, '#f0cc7e');
    pipeGrad.addColorStop(0.5, '#9d6822');
    pipeGrad.addColorStop(1, '#4c2f0c');
    ctx.fillStyle = pipeGrad;
    ctx.fillRect(nextX + 20, nextY - 7, LAUNCHER_X - nextX - 52, 14);

    // Hopper dish
    ctx.beginPath();
    ctx.arc(nextX, nextY, 27, 0, Math.PI * 2);
    ctx.fillStyle = '#241107';
    ctx.fill();
    ctx.strokeStyle = '#d4a353';
    ctx.lineWidth = 3;
    ctx.stroke();

    this.drawBubble(
      ctx,
      nextX,
      nextY,
      BUBBLE_RADIUS * 0.78,
      engine.nextColor,
      'normal',
      engine.elapsedTime,
      0
    );

    // Engraved brass "NEXT" plaque
    ctx.fillStyle = '#b47f30';
    this.roundRect(ctx, nextX - 24, nextY + 23, 48, 15, 3);
    ctx.fill();
    ctx.strokeStyle = '#3f240a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '700 9.5px Georgia, serif';
    ctx.fillStyle = '#1d0f05';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEXT', nextX, nextY + 30.5);

    // RIGHT-SIDE STEAM PRESSURE DIAL (Shows shots until ceiling drop!)
    const gaugeX = PLAYFIELD_RIGHT - 66;
    const gaugeY = LAUNCHER_Y + 12;
    this.drawPressureDial(ctx, gaugeX, gaugeY, engine);

    ctx.restore();
  }

  private drawPressureDial(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    engine: GameEngine
  ): void {
    const r = 27;
    // Brass bezel
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1612';
    ctx.fill();
    ctx.strokeStyle = engine.isCeilingWarning ? '#f59e0b' : '#d4a353';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Inner parchment clockface
    ctx.beginPath();
    ctx.arc(x, y, r - 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f5e8c8';
    ctx.fill();

    // Tick marks around dial
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.75 + (Math.PI * 1.5 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
      ctx.lineTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
      ctx.strokeStyle = i >= 6 ? '#b91c1c' : '#4a2e14';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Needle pointing toward red zone as shotsSinceDrop approaches shotsPerDrop
    const pressureFrac =
      engine.shotsPerDrop > 0 ? engine.shotsSinceDrop / engine.shotsPerDrop : 0;
    const needleAngle = Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, pressureFrac);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(
      x + Math.cos(needleAngle) * (r - 8),
      y + Math.sin(needleAngle) * (r - 8)
    );
    ctx.strokeStyle = engine.isCeilingWarning ? '#dc2626' : '#2c1808';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#925e1e';
    ctx.fill();

    // Numeric remaining shots beneath center
    ctx.font = '700 11px Georgia, serif';
    ctx.fillStyle = engine.isCeilingWarning ? '#b91c1c' : '#2e1a0a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(engine.shotsUntilDrop), x, y + 12);

    // Brass plaque below gauge
    ctx.fillStyle = '#b47f30';
    this.roundRect(ctx, x - 26, y + 23, 52, 15, 3);
    ctx.fill();
    ctx.strokeStyle = '#3f240a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '700 9px Georgia, serif';
    ctx.fillStyle = '#1d0f05';
    ctx.fillText('PRESSURE', x, y + 30.5);
  }

  private drawFrameWalls(ctx: CanvasRenderingContext2D, _engine: GameEngine): void {
    // Left & right riveted brass-and-iron walls
    const drawWall = (x: number) => {
      const grad = ctx.createLinearGradient(x, 0, x + WALL_THICKNESS, 0);
      grad.addColorStop(0, '#291a10');
      grad.addColorStop(0.28, '#6f4c24');
      grad.addColorStop(0.55, '#a87a38');
      grad.addColorStop(0.8, '#5a3a18');
      grad.addColorStop(1, '#26170d');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, WALL_THICKNESS, CANVAS_HEIGHT);

      // Rivets along wall
      for (let ry = 46; ry < CANVAS_HEIGHT - 20; ry += 56) {
        ctx.beginPath();
        ctx.arc(x + WALL_THICKNESS / 2, ry, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#e5be79';
        ctx.fill();
        ctx.strokeStyle = '#331e0a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    };

    drawWall(0);
    drawWall(PLAYFIELD_RIGHT);

    // Inner gleaming bumper edge rails (defines exact wall bounce plane)
    ctx.fillStyle = '#e7c178';
    ctx.fillRect(PLAYFIELD_LEFT - 2, TOP_FRAME_HEIGHT, 2.5, CANVAS_HEIGHT - TOP_FRAME_HEIGHT);
    ctx.fillRect(PLAYFIELD_RIGHT - 0.5, TOP_FRAME_HEIGHT, 2.5, CANVAS_HEIGHT - TOP_FRAME_HEIGHT);

    // Top arched iron-and-brass header beam
    const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_FRAME_HEIGHT);
    topGrad.addColorStop(0, '#3a2414');
    topGrad.addColorStop(0.45, '#9d6f30');
    topGrad.addColorStop(0.85, '#593917');
    topGrad.addColorStop(1, '#26170b');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, TOP_FRAME_HEIGHT);

    // Corner brass bosses
    for (const cx of [14, CANVAS_WIDTH - 14]) {
      ctx.beginPath();
      ctx.arc(cx, TOP_FRAME_HEIGHT / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#e8c27b';
      ctx.fill();
      ctx.strokeStyle = '#3a220b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Center title engraved in top bar
    ctx.font = '700 12px Georgia, serif';
    ctx.fillStyle = '#fbe5b2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦ BUBBLELUBBA FOUNDRY ✦', CANVAS_WIDTH / 2, TOP_FRAME_HEIGHT / 2 + 0.5);
  }

  public drawBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: BubbleColor | null,
    special: SpecialType,
    time: number,
    morphFlash: number
  ): void {
    if (r <= 1) return;
    ctx.save();
    ctx.translate(x, y);

    if (special === 'stone') {
      this.drawStoneBubble(ctx, r);
    } else if (special === 'star') {
      this.drawStarBubble(ctx, r, time);
    } else if (special === 'rainbow') {
      this.drawRainbowBubble(ctx, r, time);
    } else if (color) {
      this.drawNormalBubble(ctx, r, color);
    }

    // Chromatic flash overlay right after a Rainbow morph
    if (morphFlash > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (1 + (1 - morphFlash) * 0.25), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${morphFlash * 0.9})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawNormalBubble(
    ctx: CanvasRenderingContext2D,
    r: number,
    color: BubbleColor
  ): void {
    const pal = COLOR_PALETTE[color];
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.1, 0, 0, r);
    grad.addColorStop(0, pal.light);
    grad.addColorStop(0.45, pal.base);
    grad.addColorStop(1, pal.dark);

    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rim shading
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.72;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Colorblind-friendly subtle etched alchemical glyph inside
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.7;
    const s = r * 0.36;
    ctx.beginPath();
    switch (color) {
      case 'red': // Diamond
        ctx.moveTo(0, -s * 1.15);
        ctx.lineTo(s * 0.9, 0);
        ctx.lineTo(0, s * 1.15);
        ctx.lineTo(-s * 0.9, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'blue': // Droplet
        ctx.moveTo(0, -s * 1.1);
        ctx.quadraticCurveTo(s * 1.0, s * 0.2, 0, s * 1.05);
        ctx.quadraticCurveTo(-s * 1.0, s * 0.2, 0, -s * 1.1);
        ctx.fill();
        ctx.stroke();
        break;
      case 'green': // Triangle/Leaf
        ctx.moveTo(0, -s);
        ctx.lineTo(s, s * 0.85);
        ctx.lineTo(-s, s * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case 'yellow': // Sun circle
        ctx.arc(0, 0, s * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      case 'purple': // Crescent
        ctx.arc(0, 0, s * 0.85, 0.4, Math.PI * 1.7);
        ctx.stroke();
        break;
      case 'teal': // Hexagon
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = Math.cos(a) * s;
          const py = Math.sin(a) * s;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
    }
    ctx.restore();

    // Glossy glass orb specular highlight
    ctx.save();
    ctx.translate(-r * 0.32, -r * 0.34);
    ctx.rotate(-0.55);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.32, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fill();
    ctx.restore();
  }

  private drawStarBubble(
    ctx: CanvasRenderingContext2D,
    r: number,
    time: number
  ): void {
    const pulse = 0.92 + 0.08 * Math.sin(time * 5);
    const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 2, 0, 0, r);
    grad.addColorStop(0, '#fffbeb');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(1, '#78350f');

    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Brass filigree ring
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Rotating 5-point golden star core
    ctx.save();
    ctx.rotate(time * 0.9);
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 0.66 : r * 0.3;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#fffef0';
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Specular glint
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.34, r * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
  }

  private drawRainbowBubble(
    ctx: CanvasRenderingContext2D,
    r: number,
    time: number
  ): void {
    // Iridescent cycling conic-like radial sheen
    const hueBase = (time * 85) % 360;
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, `hsl(${hueBase}, 90%, 66%)`);
    grad.addColorStop(0.28, `hsl(${(hueBase + 80) % 360}, 90%, 60%)`);
    grad.addColorStop(0.55, `hsl(${(hueBase + 165) % 360}, 90%, 58%)`);
    grad.addColorStop(0.82, `hsl(${(hueBase + 250) % 360}, 90%, 62%)`);
    grad.addColorStop(1, `hsl(${(hueBase + 330) % 360}, 90%, 60%)`);

    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner opalescent prism ring
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Swirling inner highlight
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();

    // Outer metallic rim
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.8, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawStoneBubble(ctx: CanvasRenderingContext2D, r: number): void {
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
    grad.addColorStop(0, '#9ca3af');
    grad.addColorStop(0.5, '#4b5563');
    grad.addColorStop(1, '#1f2937');

    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Forged iron cross-straps
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, -r * 0.68);
    ctx.lineTo(r * 0.68, r * 0.68);
    ctx.moveTo(r * 0.68, -r * 0.68);
    ctx.lineTo(-r * 0.68, r * 0.68);
    ctx.stroke();

    // Center cast-iron plate
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = '#374151';
    ctx.fill();
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Perimeter rivets
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#d1d5db';
      ctx.fill();
    }

    // Hard steel rim
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.save();
    for (const p of engine.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ring') {
        const expand = 1 + (1 - alpha) * 1.25;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * expand, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 3 * alpha;
        ctx.stroke();
      } else if (p.kind === 'starbeam' && p.targetX !== undefined && p.targetY !== undefined) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.targetX, p.targetY);
        ctx.strokeStyle = '#fef08a';
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 4.5 * alpha;
        ctx.stroke();
      } else if (p.kind === 'steam') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.28;
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of engine.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(15 * ft.scale)}px Georgia, serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(20, 10, 4, 0.9)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private drawGear(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    outerR: number,
    teeth: number,
    angle: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const innerR = outerR * 0.78;
    const step = (Math.PI * 2) / teeth;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.25;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.75;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 22, 8, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Inner cutout
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#24140a';
    ctx.fill();
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
