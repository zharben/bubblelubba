export type BubbleColor = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'teal';

export type SpecialType = 'normal' | 'star' | 'rainbow' | 'stone';

export type Difficulty = 'relaxed' | 'standard' | 'master';

export const ALL_COLORS: readonly BubbleColor[] = [
  'red',
  'blue',
  'green',
  'yellow',
  'purple',
  'teal',
] as const;

export interface ColorPalette {
  name: string;
  base: string;
  light: string;
  dark: string;
  glow: string;
  rim: string;
}

export const COLOR_PALETTE: Record<BubbleColor, ColorPalette> = {
  red: {
    name: 'Ruby',
    base: '#e53e3e',
    light: '#feb2b2',
    dark: '#741616',
    glow: 'rgba(239, 68, 68, 0.55)',
    rim: '#fc8181',
  },
  blue: {
    name: 'Sapphire',
    base: '#3182ce',
    light: '#bee3f8',
    dark: '#16356b',
    glow: 'rgba(59, 130, 246, 0.55)',
    rim: '#63b3ed',
  },
  green: {
    name: 'Emerald',
    base: '#16a34a',
    light: '#bbf7d0',
    dark: '#0b4724',
    glow: 'rgba(34, 197, 94, 0.55)',
    rim: '#4ade80',
  },
  yellow: {
    name: 'Amber',
    base: '#eab308',
    light: '#fef08a',
    dark: '#7c4a03',
    glow: 'rgba(234, 179, 8, 0.55)',
    rim: '#fde047',
  },
  purple: {
    name: 'Amethyst',
    base: '#9333ea',
    light: '#e9d5ff',
    dark: '#421275',
    glow: 'rgba(168, 85, 247, 0.55)',
    rim: '#c084fc',
  },
  teal: {
    name: 'Aether',
    base: '#0891b2',
    light: '#a5f3fc',
    dark: '#0e4254',
    glow: 'rgba(6, 182, 212, 0.55)',
    rim: '#22d3ee',
  },
};

// Virtual canvas & playfield geometry (logical pixels, scaled crisply by DPR)
export const BUBBLE_RADIUS = 24;
export const BUBBLE_DIAMETER = BUBBLE_RADIUS * 2;
export const ROW_HEIGHT = BUBBLE_RADIUS * Math.sqrt(3); // ~41.569

export const COLS_EVEN = 8;
export const COLS_ODD = 7;

export const WALL_THICKNESS = 28;
export const PLAYFIELD_WIDTH = COLS_EVEN * BUBBLE_DIAMETER; // 384
export const PLAYFIELD_LEFT = WALL_THICKNESS; // 28
export const PLAYFIELD_RIGHT = WALL_THICKNESS + PLAYFIELD_WIDTH; // 412

export const CANVAS_WIDTH = PLAYFIELD_WIDTH + WALL_THICKNESS * 2; // 440
export const CANVAS_HEIGHT = 720;

export const TOP_FRAME_HEIGHT = 30;
export const BASE_CEILING_Y = 44;
export const DEAD_LINE_Y = 556;

export const LAUNCHER_X = CANVAS_WIDTH / 2; // 220
export const LAUNCHER_Y = 638;

export const MIN_AIM_ANGLE = -Math.PI + 0.16; // ~ -171 deg (leftmost upward)
export const MAX_AIM_ANGLE = -0.16; // ~ -9 deg (rightmost upward)
export const PROJECTILE_SPEED = 940; // px/s

export interface DifficultyConfig {
  label: string;
  shotTimerSeconds: number;
  ceilingDropOffset: number;
  maxAimBounces: number;
  scoreMultiplier: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  relaxed: {
    label: 'Relaxed',
    shotTimerSeconds: 18,
    ceilingDropOffset: 2,
    maxAimBounces: 2,
    scoreMultiplier: 0.85,
  },
  standard: {
    label: 'Standard',
    shotTimerSeconds: 12,
    ceilingDropOffset: 0,
    maxAimBounces: 1,
    scoreMultiplier: 1.0,
  },
  master: {
    label: 'Clockwork',
    shotTimerSeconds: 8,
    ceilingDropOffset: -1,
    maxAimBounces: 0,
    scoreMultiplier: 1.5,
  },
};

export interface GridBubble {
  id: number;
  row: number;
  col: number;
  color: BubbleColor | null; // null for star, rainbow, stone
  special: SpecialType;
  scaleAnim: number; // 0..1 spawn/snap pop-in
  morphFlash: number; // >0 when rainbow recently morphed
  shimmerPhase: number;
}

export interface FulcrumBubble {
  id: number;
  localRow: number; // -2, -1 (above beam), +1, +2 (below beam)
  localCol: number;
  color: BubbleColor | null;
  special: SpecialType;
  scaleAnim: number;
  morphFlash: number;
  shimmerPhase: number;
}

export interface FulcrumState {
  id: string;
  pivotX: number;
  pivotY: number;
  armSlots: number; // slots per side (e.g. 2 or 3)
  beamHalfLength: number;
  beamHalfThickness: number;
  angle: number; // radians, positive = tilted clockwise (right down)
  angularVelocity: number;
  targetAngle: number;
  leftWeight: number;
  rightWeight: number;
  bubbles: Map<string, FulcrumBubble>;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: BubbleColor;
  bounces: number;
  trail: Array<{ x: number; y: number }>;
}

export interface FallingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: BubbleColor | null;
  special: SpecialType;
  rotation: number;
  vRot: number;
  alpha: number;
}

export interface PopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'ring' | 'steam' | 'starbeam' | 'shard';
  targetX?: number;
  targetY?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface LevelBubbleSpec {
  row: number;
  col: number;
  color: BubbleColor | null;
  special: SpecialType;
}

export interface LevelFulcrumSpec {
  id: string;
  pivotX: number;
  pivotY: number;
  armSlots: number;
  bubbles: Array<{
    localRow: number;
    localCol: number;
    color: BubbleColor | null;
    special: SpecialType;
  }>;
}

export interface LevelDefinition {
  id: number;
  name: string;
  subtitle: string;
  shotsPerDrop: number;
  colors: BubbleColor[];
  parShots: number;
  features: Array<'star' | 'rainbow' | 'stone' | 'fulcrum'>;
  bubbles: LevelBubbleSpec[];
  fulcrums: LevelFulcrumSpec[];
}

export type GameStatus = 'title' | 'playing' | 'paused' | 'won' | 'lost';

export interface HudSnapshot {
  status: GameStatus;
  stageIndex: number;
  stageCount: number;
  stageName: string;
  stageSubtitle: string;
  score: number;
  bestScore: number;
  shotsFired: number;
  shotsUntilDrop: number;
  shotsPerDrop: number;
  ceilingDrops: number;
  shotTimerRemaining: number;
  shotTimerMax: number;
  remainingBubbles: number;
  comboCount: number;
  lastAvalanche: number;
  difficulty: Difficulty;
  muted: boolean;
  starsEarned: number;
  activeFeatures: Array<'star' | 'rainbow' | 'stone' | 'fulcrum'>;
  stageStars: Record<number, number>;
}
