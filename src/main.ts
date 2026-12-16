import './style.css';
import { GameEngine } from './game/engine';
import { LEVELS } from './game/levels';
import { SteampunkRenderer } from './game/renderer';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  Difficulty,
  HudSnapshot,
  LAUNCHER_Y,
} from './game/types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

// HUD elements
const hudStage = document.getElementById('hud-stage')!;
const hudStageName = document.getElementById('hud-stage-name')!;
const hudStageSub = document.getElementById('hud-stage-sub')!;
const hudScore = document.getElementById('hud-score')!;
const hudBest = document.getElementById('hud-best')!;
const hudShots = document.getElementById('hud-shots')!;
const hudRemaining = document.getElementById('hud-remaining')!;
const hudPressureText = document.getElementById('hud-pressure-text')!;
const hudPressurePips = document.getElementById('hud-pressure-pips')!;

const mobileStage = document.getElementById('mobile-stage')!;
const mobileScore = document.getElementById('mobile-score')!;
const mobilePressure = document.getElementById('mobile-pressure')!;
const btnMute = document.getElementById('btn-mute')!;
const btnMobileMute = document.getElementById('btn-mobile-mute')!;

// Overlays
const overlayTitle = document.getElementById('overlay-title')!;
const overlayPause = document.getElementById('overlay-pause')!;
const overlayWin = document.getElementById('overlay-win')!;
const overlayLose = document.getElementById('overlay-lose')!;
const pauseStageInfo = document.getElementById('pause-stage-info')!;
const winStars = document.getElementById('win-stars')!;
const winSummary = document.getElementById('win-summary')!;
const loseSummary = document.getElementById('lose-summary')!;
const btnNextStage = document.getElementById('btn-next-stage') as HTMLButtonElement;

// Stage Select modal
const stageModal = document.getElementById('stage-modal')!;
const stageGrid = document.getElementById('stage-grid')!;

const renderer = new SteampunkRenderer();
const engine = new GameEngine(renderHud);

// Setup crisp HiDPI backing store
function setupCanvasDpr(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(CANVAS_WIDTH * dpr);
  canvas.height = Math.round(CANVAS_HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
setupCanvasDpr();
window.addEventListener('resize', setupCanvasDpr);

const FEATURE_LABELS: Record<'star' | 'rainbow' | 'stone' | 'fulcrum', string> = {
  star: '★ Star',
  rainbow: '◈ Rainbow',
  stone: '◆ Stone',
  fulcrum: '⚖ Fulcrum',
};

function renderHud(snap: HudSnapshot): void {
  hudStage.textContent = `${snap.stageIndex + 1} / ${snap.stageCount}`;
  hudStageName.textContent = snap.stageName;
  hudStageSub.textContent = snap.stageSubtitle;
  hudScore.textContent = snap.score.toLocaleString();
  hudBest.textContent = snap.bestScore.toLocaleString();
  hudShots.textContent = String(snap.shotsFired);
  hudRemaining.textContent = String(snap.remainingBubbles);

  const dropLabel =
    snap.shotsUntilDrop === 1 ? 'NEXT SHOT!' : `${snap.shotsUntilDrop} shots`;
  hudPressureText.textContent = dropLabel;

  // Render pressure pips
  const used = snap.shotsPerDrop - snap.shotsUntilDrop;
  hudPressurePips.innerHTML = '';
  for (let i = 0; i < snap.shotsPerDrop; i++) {
    const pip = document.createElement('span');
    pip.className = 'pressure-pip';
    if (i < used) {
      pip.classList.add(snap.shotsUntilDrop <= 1 ? 'danger' : 'filled');
    }
    hudPressurePips.appendChild(pip);
  }

  // Mobile header sync
  mobileStage.textContent = `Stg ${snap.stageIndex + 1}`;
  mobileScore.textContent = snap.score.toLocaleString();
  mobilePressure.textContent =
    snap.shotsUntilDrop <= 1 ? 'DROP!' : `Drop: ${snap.shotsUntilDrop}`;
  mobilePressure.classList.toggle('warning', snap.shotsUntilDrop <= 1);

  // Sound buttons
  btnMute.textContent = snap.muted ? 'Sound: Off' : 'Sound: On';
  btnMobileMute.textContent = snap.muted ? '🔇' : '🔊';

  // Sync difficulty button highlights
  document.querySelectorAll<HTMLButtonElement>('.diff-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === snap.difficulty);
  });

  // Highlight active hazards in Field Manual
  document.querySelectorAll<HTMLElement>('.hazard-item').forEach((item) => {
    const feat = item.dataset.feature as 'star' | 'rainbow' | 'stone' | 'fulcrum';
    item.classList.toggle('active-in-stage', snap.activeFeatures.includes(feat));
  });

  // Overlays
  overlayTitle.classList.toggle('hidden', snap.status !== 'title');
  overlayPause.classList.toggle('hidden', snap.status !== 'paused');
  overlayWin.classList.toggle('hidden', snap.status !== 'won');
  overlayLose.classList.toggle('hidden', snap.status !== 'lost');

  if (snap.status === 'paused') {
    pauseStageInfo.textContent = `Stage ${snap.stageIndex + 1} — ${snap.stageName}`;
  } else if (snap.status === 'won') {
    winStars.textContent =
      '★'.repeat(snap.starsEarned) + '☆'.repeat(3 - snap.starsEarned);
    winSummary.textContent = `Cleared in ${snap.shotsFired} shots · Total Score: ${snap.score.toLocaleString()}`;
    const isLastStage = snap.stageIndex >= snap.stageCount - 1;
    btnNextStage.textContent = isLastStage ? 'Play From Stage 1 ↻' : 'Next Stage →';
  } else if (snap.status === 'lost') {
    loseSummary.textContent = `Stage ${snap.stageIndex + 1} (${snap.stageName}) · Score: ${snap.score.toLocaleString()}`;
  }
}

function buildStageModal(): void {
  const snap = engine.getHudSnapshot();
  stageGrid.innerHTML = '';
  LEVELS.forEach((lvl, idx) => {
    const btn = document.createElement('button');
    btn.className = 'stage-tile';
    if (idx === snap.stageIndex) btn.classList.add('current');

    const earned = snap.stageStars[lvl.id] ?? 0;
    const starsStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
    const tagsHtml =
      lvl.features.length > 0
        ? lvl.features
            .map((f) => `<span class="stage-tag">${FEATURE_LABELS[f]}</span>`)
            .join('')
        : '<span class="stage-tag">Classic</span>';

    btn.innerHTML = `
      <div class="stage-tile-top">
        <span class="stage-num">STAGE ${lvl.id}</span>
        <span class="stage-stars">${starsStr}</span>
      </div>
      <div class="stage-tile-name">${lvl.name}</div>
      <div class="stage-tags">${tagsHtml}</div>
    `;
    btn.addEventListener('click', () => {
      closeStageModal();
      engine.selectStage(idx);
    });
    stageGrid.appendChild(btn);
  });
}

function openStageModal(): void {
  buildStageModal();
  stageModal.classList.remove('hidden');
}

function closeStageModal(): void {
  stageModal.classList.add('hidden');
}

// ======================================================
// POINTER (TOUCH & MOUSE) AIMING + FIRING ON PLAYFIELD
// ======================================================
let activeTouchPointerId: number | null = null;
let touchAimCancelled = false;

function getCanvasCoords(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
    y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  if (engine.status !== 'playing') return;
  const pt = getCanvasCoords(e.clientX, e.clientY);

  if (e.pointerType === 'mouse') {
    if (e.button !== 0) return;
    engine.aimAtPoint(pt.x, pt.y);
    engine.fire();
    return;
  }

  // Touch / Pen: press & drag to aim, lift to fire (drag below launcher to cancel)
  activeTouchPointerId = e.pointerId;
  touchAimCancelled = false;
  canvas.setPointerCapture(e.pointerId);
  engine.aimAtPoint(pt.x, pt.y);
});

canvas.addEventListener('pointermove', (e) => {
  if (engine.status !== 'playing') return;
  const pt = getCanvasCoords(e.clientX, e.clientY);

  if (e.pointerType === 'mouse') {
    engine.aimAtPoint(pt.x, pt.y);
    return;
  }

  if (e.pointerId === activeTouchPointerId) {
    // Allow cancelling shot if player drags far below launcher center
    if (pt.y > LAUNCHER_Y + 42) {
      touchAimCancelled = true;
    } else {
      touchAimCancelled = false;
      engine.aimAtPoint(pt.x, pt.y);
    }
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') return;
  if (e.pointerId === activeTouchPointerId) {
    activeTouchPointerId = null;
    if (!touchAimCancelled && engine.status === 'playing') {
      engine.fire();
    }
    touchAimCancelled = false;
  }
});

canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerId === activeTouchPointerId) {
    activeTouchPointerId = null;
    touchAimCancelled = false;
  }
});

// ======================================================
// KEYBOARD & TACTILE THUMB CONTROLS
// ======================================================
const heldKeys = new Set<string>();
let thumbRotateDir = 0; // -1 left, +1 right

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', ' '].includes(e.key)) {
    e.preventDefault();
  }
  heldKeys.add(e.code);

  if (e.repeat) return;

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Enter') {
    if (engine.status === 'title') {
      engine.startGame(0);
    } else if (engine.status === 'playing') {
      engine.fire();
    } else if (engine.status === 'won') {
      engine.nextStage();
    } else if (engine.status === 'lost') {
      engine.restartStage();
    }
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!stageModal.classList.contains('hidden')) {
      closeStageModal();
    } else {
      engine.togglePause();
    }
  } else if (e.code === 'KeyR' && engine.status === 'playing') {
    engine.restartStage();
  } else if (e.code === 'KeyM') {
    engine.toggleMute();
  }
});

window.addEventListener('keyup', (e) => {
  heldKeys.delete(e.code);
});

function bindHoldRotate(buttonId: string, dir: -1 | 1): void {
  const el = document.getElementById(buttonId);
  if (!el) return;
  const start = (e: Event) => {
    e.preventDefault();
    thumbRotateDir = dir;
  };
  const stop = () => {
    if (thumbRotateDir === dir) thumbRotateDir = 0;
  };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('pointercancel', stop);
}

bindHoldRotate('btn-aim-left', -1);
bindHoldRotate('btn-aim-right', 1);
bindHoldRotate('btn-p-left', -1);
bindHoldRotate('btn-p-right', 1);

for (const fireId of ['btn-fire', 'btn-p-fire']) {
  const el = document.getElementById(fireId);
  el?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (engine.status === 'playing') {
      engine.fire();
    }
  });
}

// ======================================================
// UI BUTTON WIRING
// ======================================================
document.getElementById('btn-play-start')?.addEventListener('click', () => {
  engine.startGame(0);
});
document.getElementById('btn-open-stages-title')?.addEventListener('click', openStageModal);
document.getElementById('btn-stages')?.addEventListener('click', openStageModal);
document.getElementById('btn-mobile-stages')?.addEventListener('click', openStageModal);
document.getElementById('btn-stages-pause')?.addEventListener('click', openStageModal);
document.getElementById('btn-stages-win')?.addEventListener('click', openStageModal);
document.getElementById('btn-stages-lose')?.addEventListener('click', openStageModal);
document.getElementById('btn-close-stages')?.addEventListener('click', closeStageModal);
stageModal.addEventListener('click', (e) => {
  if (e.target === stageModal) closeStageModal();
});

document.getElementById('btn-restart')?.addEventListener('click', () => engine.restartStage());
document.getElementById('btn-restart-pause')?.addEventListener('click', () => engine.restartStage());
document.getElementById('btn-replay-win')?.addEventListener('click', () => engine.restartStage());
document.getElementById('btn-retry')?.addEventListener('click', () => engine.restartStage());
document.getElementById('btn-next-stage')?.addEventListener('click', () => engine.nextStage());

document.getElementById('btn-pause')?.addEventListener('click', () => engine.togglePause());
document.getElementById('btn-mobile-pause')?.addEventListener('click', () => engine.togglePause());
document.getElementById('btn-resume')?.addEventListener('click', () => engine.togglePause());

document.getElementById('btn-mute')?.addEventListener('click', () => engine.toggleMute());
document.getElementById('btn-mobile-mute')?.addEventListener('click', () => engine.toggleMute());

document.querySelectorAll<HTMLButtonElement>('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const diff = btn.dataset.diff as Difficulty;
    if (diff) {
      engine.setDifficulty(diff);
    }
  });
});

// ======================================================
// MAIN ANIMATION LOOP
// ======================================================
let lastFrameTime = performance.now();

function frame(now: number): void {
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  // Smooth keyboard / thumb-button rotation
  if (engine.status === 'playing') {
    const fine = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight');
    const speed = fine ? 0.85 : 1.95;
    let dir = thumbRotateDir;
    if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) dir -= 1;
    if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) dir += 1;
    if (dir !== 0) {
      engine.rotateAim(Math.sign(dir) * speed * dt);
    }
  }

  engine.update(dt);
  renderer.render(ctx, engine);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
