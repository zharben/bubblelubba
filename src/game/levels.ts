import {
  BubbleColor,
  LevelBubbleSpec,
  LevelDefinition,
  LevelFulcrumSpec,
  PLAYFIELD_LEFT,
  PLAYFIELD_WIDTH,
  SpecialType,
} from './types';

const CHAR_MAP: Record<string, { color: BubbleColor | null; special: SpecialType }> = {
  R: { color: 'red', special: 'normal' },
  B: { color: 'blue', special: 'normal' },
  G: { color: 'green', special: 'normal' },
  Y: { color: 'yellow', special: 'normal' },
  P: { color: 'purple', special: 'normal' },
  T: { color: 'teal', special: 'normal' },
  '*': { color: null, special: 'star' },
  '?': { color: null, special: 'rainbow' },
  '#': { color: null, special: 'stone' },
};

function parseGrid(rows: string[]): LevelBubbleSpec[] {
  const specs: LevelBubbleSpec[] = [];
  for (let r = 0; r < rows.length; r++) {
    const tokens = rows[r].trim().split(/\s+/);
    for (let c = 0; c < tokens.length; c++) {
      const ch = tokens[c];
      if (!ch || ch === '.') continue;
      const mapped = CHAR_MAP[ch];
      if (!mapped) {
        throw new Error(`Unknown level token "${ch}" at row ${r}, col ${c}`);
      }
      specs.push({
        row: r,
        col: c,
        color: mapped.color,
        special: mapped.special,
      });
    }
  }
  return specs;
}

function fb(
  localRow: number,
  localCol: number,
  code: keyof typeof CHAR_MAP
): LevelFulcrumSpec['bubbles'][number] {
  const m = CHAR_MAP[code];
  return { localRow, localCol, color: m.color, special: m.special };
}

const CENTER_X = PLAYFIELD_LEFT + PLAYFIELD_WIDTH / 2; // 220

export const LEVELS: LevelDefinition[] = [
  // STAGE 1: Apprentice Foundry — Core matching & first avalanches
  {
    id: 1,
    name: 'Apprentice Foundry',
    subtitle: 'Match 3 colors & sever clusters to drop avalanches',
    shotsPerDrop: 8,
    colors: ['red', 'blue', 'green', 'yellow'],
    parShots: 14,
    features: [],
    bubbles: parseGrid([
      'R R B B G G Y Y',
      ' R R B B G G Y ',
      '. B B Y Y R R .',
      '. . Y G G B . .',
    ]),
    fulcrums: [],
  },

  // STAGE 2: Brass Arches — Twin hanging columns rewarding top-cut bank shots
  {
    id: 2,
    name: 'Brass Arches',
    subtitle: 'Bank shots off the side walls to sever high anchors',
    shotsPerDrop: 7,
    colors: ['red', 'blue', 'green', 'yellow'],
    parShots: 14,
    features: [],
    bubbles: parseGrid([
      'R R . . . . B B',
      ' R Y . . . G B ',
      '. Y Y . . G G .',
      '. G R . . Y R .',
      '. . R B B Y . .',
    ]),
    fulcrums: [],
  },

  // STAGE 3: Starlight Vault — Introduces Star Bubbles
  {
    id: 3,
    name: 'Starlight Vault',
    subtitle: 'Hit a Star Bubble to pop every matching color on screen',
    shotsPerDrop: 7,
    colors: ['red', 'blue', 'green', 'yellow', 'purple'],
    parShots: 15,
    features: ['star'],
    bubbles: parseGrid([
      'R B G Y Y G B R',
      ' R B P P P B R ',
      '. G * Y Y * G .',
      '. . P R R P . .',
      '. . . B B . . .',
    ]),
    fulcrums: [],
  },

  // STAGE 4: Prism Alchemist — Introduces Rainbow Bubbles
  {
    id: 4,
    name: 'Prism Alchemist',
    subtitle: 'Rainbow Bubbles morph into whatever color pops beside them',
    shotsPerDrop: 7,
    colors: ['red', 'blue', 'green', 'yellow'],
    parShots: 16,
    features: ['rainbow'],
    bubbles: parseGrid([
      'R R Y Y B B G G',
      ' R ? Y . B ? G ',
      '. Y Y R R B B .',
      '. . ? G G ? . .',
      '. . . R B . . .',
    ]),
    fulcrums: [],
  },

  // STAGE 5: Ironclad Bastion — Introduces Indestructible Stone Bubbles
  {
    id: 5,
    name: 'Ironclad Bastion',
    subtitle: 'Stone Bubbles cannot pop — sever their anchors to drop them!',
    shotsPerDrop: 7,
    colors: ['red', 'blue', 'green', 'yellow'],
    parShots: 15,
    features: ['stone'],
    bubbles: parseGrid([
      'R R B B G G Y Y',
      ' R R B B G G Y ',
      '. # # Y Y # # .',
      '. . # R R # . .',
      '. . . B G . . .',
    ]),
    fulcrums: [],
  },

  // STAGE 6: The Pendulum — Introduces Pulley / Fulcrum Block
  {
    id: 6,
    name: 'The Pendulum',
    subtitle: 'Pivoting fulcrums tilt toward the heavier side',
    shotsPerDrop: 8,
    colors: ['red', 'blue', 'green', 'yellow'],
    parShots: 16,
    features: ['fulcrum'],
    bubbles: parseGrid([
      'R R G G B B Y Y',
      ' . R G . B Y . ',
    ]),
    fulcrums: [
      {
        id: 'fulcrum-main',
        pivotX: CENTER_X,
        pivotY: 326,
        armSlots: 2,
        bubbles: [
          // Top of beam
          fb(-1, -2, 'R'),
          fb(-1, -1, 'R'),
          fb(-1, 0, 'B'),
          fb(-1, 1, 'B'),
          // Hanging underneath (heavier on right side initially!)
          fb(1, -2, 'G'),
          fb(1, 0, 'Y'),
          fb(1, 1, 'Y'),
          fb(2, 1, 'G'),
        ],
      },
    ],
  },

  // STAGE 7: Heavy Counterweight — Fulcrum + Stone Bubbles
  {
    id: 7,
    name: 'Heavy Counterweight',
    subtitle: 'Stone weights tip the scales — cut their colored tethers!',
    shotsPerDrop: 7,
    colors: ['red', 'blue', 'green', 'yellow', 'purple'],
    parShots: 17,
    features: ['fulcrum', 'stone'],
    bubbles: parseGrid([
      'P P B B B B P P',
      ' . P Y . Y P . ',
      '. . # . . # . .',
    ]),
    fulcrums: [
      {
        id: 'fulcrum-weight',
        pivotX: CENTER_X,
        pivotY: 334,
        armSlots: 2,
        bubbles: [
          // Left side loaded with a heavy stone hanging below Red
          fb(-1, -2, 'G'),
          fb(-1, -1, 'G'),
          fb(1, -2, 'R'),
          fb(1, -1, 'R'),
          fb(2, -1, '#'),
          // Right side with Yellow & Blue
          fb(-1, 0, 'Y'),
          fb(-1, 1, 'Y'),
          fb(1, 0, 'B'),
          fb(1, 1, 'B'),
          fb(2, 1, '#'),
        ],
      },
    ],
  },

  // STAGE 8: Prismatic Gears — Rainbow + Star + Stone synergy
  {
    id: 8,
    name: 'Prismatic Gears',
    subtitle: 'Chain Stars and Rainbows around ironclad walls',
    shotsPerDrop: 6,
    colors: ['red', 'blue', 'green', 'yellow', 'purple'],
    parShots: 17,
    features: ['star', 'rainbow', 'stone'],
    bubbles: parseGrid([
      'R R P P G G B B',
      ' R ? P * G ? B ',
      '. # Y Y Y Y # .',
      '. . R ? ? B . .',
      '. . . # # . . .',
    ]),
    fulcrums: [],
  },

  // STAGE 9: Twin Fulcrums — Two staggered pivoting platforms
  {
    id: 9,
    name: 'Twin Fulcrums',
    subtitle: 'Thread bank shots between twin counterbalanced beams',
    shotsPerDrop: 7,
    colors: ['red', 'blue', 'green', 'yellow', 'purple'],
    parShots: 19,
    features: ['fulcrum', 'star'],
    bubbles: parseGrid([
      'Y Y . P P . Y Y',
      ' . Y . * . Y . ',
    ]),
    fulcrums: [
      {
        id: 'fulcrum-left',
        pivotX: PLAYFIELD_LEFT + 114,
        pivotY: 268,
        armSlots: 2,
        bubbles: [
          fb(-1, -2, 'R'),
          fb(-1, -1, 'R'),
          fb(-1, 0, 'G'),
          fb(1, -2, 'B'),
          fb(1, -1, 'B'),
          fb(1, 1, 'G'),
        ],
      },
      {
        id: 'fulcrum-right',
        pivotX: PLAYFIELD_LEFT + PLAYFIELD_WIDTH - 114,
        pivotY: 392,
        armSlots: 2,
        bubbles: [
          fb(-1, -1, 'P'),
          fb(-1, 0, 'Y'),
          fb(-1, 1, 'Y'),
          fb(1, -2, 'P'),
          fb(1, 0, 'R'),
          fb(1, 1, 'R'),
        ],
      },
    ],
  },

  // STAGE 10: Clockwork Fortress — Dense Stone Shield + Hidden Stars
  {
    id: 10,
    name: 'Clockwork Fortress',
    subtitle: 'Bank through the side sluices to detonate the inner vault',
    shotsPerDrop: 6,
    colors: ['red', 'blue', 'green', 'yellow', 'teal'],
    parShots: 18,
    features: ['star', 'stone'],
    bubbles: parseGrid([
      'T T R R B B G G',
      ' T * R Y B * G ',
      '. . R Y Y B . .',
      '. # # G T # # .',
      '. . # # # # . .',
    ]),
    fulcrums: [],
  },

  // STAGE 11: Alchemist's Balance — Fulcrum with Rainbow + Stone + 6 Colors
  {
    id: 11,
    name: "Alchemist's Balance",
    subtitle: 'Six alchemical elements suspended over a delicate fulcrum',
    shotsPerDrop: 6,
    colors: ['red', 'blue', 'green', 'yellow', 'purple', 'teal'],
    parShots: 20,
    features: ['fulcrum', 'rainbow', 'stone'],
    bubbles: parseGrid([
      'T T R R B B P P',
      ' T ? R G B ? P ',
      '. . Y # # Y . .',
    ]),
    fulcrums: [
      {
        id: 'fulcrum-alchemist',
        pivotX: CENTER_X,
        pivotY: 350,
        armSlots: 2,
        bubbles: [
          fb(-1, -2, 'G'),
          fb(-1, -1, '?'),
          fb(-1, 0, '?'),
          fb(-1, 1, 'T'),
          fb(1, -2, 'Y'),
          fb(1, -1, 'Y'),
          fb(1, 0, 'P'),
          fb(1, 1, 'P'),
          fb(2, -1, '#'),
          fb(2, 1, 'R'),
        ],
      },
    ],
  },

  // STAGE 12: Grand Clocktower — Master Stage with ALL Mechanics
  {
    id: 12,
    name: 'Grand Clocktower',
    subtitle: 'Master all clockwork hazards to conquer the foundry',
    shotsPerDrop: 6,
    colors: ['red', 'blue', 'green', 'yellow', 'purple', 'teal'],
    parShots: 22,
    features: ['star', 'rainbow', 'stone', 'fulcrum'],
    bubbles: parseGrid([
      'R B G Y Y G B R',
      ' R * P T P * R ',
      '. ? # T T # ? .',
      '. . G B B G . .',
    ]),
    fulcrums: [
      {
        id: 'fulcrum-grand',
        pivotX: CENTER_X,
        pivotY: 382,
        armSlots: 2,
        bubbles: [
          fb(-1, -2, 'T'),
          fb(-1, -1, 'P'),
          fb(-1, 0, 'P'),
          fb(-1, 1, 'T'),
          fb(1, -2, 'R'),
          fb(1, -1, '?'),
          fb(1, 0, '?'),
          fb(1, 1, 'B'),
          fb(2, -1, '#'),
          fb(2, 1, '#'),
        ],
      },
    ],
  },
];
