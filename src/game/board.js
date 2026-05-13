import { BOARD_SIZE, PLAYERS } from './constants.js';

export const STARTING_FORMATIONS = [
  {
    name: 'Balanced Opening',
    difficulty: 1,
    notes: 'Classic split lines with a central two-jump route.',
    enemies: [
      [0, 1, 'soldier'],
      [0, 3, 'soldier'],
      [1, 2, 'soldier', true],
      [1, 4, 'bomber'],
      [3, 2, 'soldier'],
      [3, 4, 'phantom'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 5, 'soldier'],
      [5, 0, 'lancer'],
      [5, 2, 'bulwark'],
      [5, 4, 'broker'],
    ],
  },
  {
    name: 'Staggered Front',
    difficulty: 1,
    notes: 'Readable diagonal pressure with multiple landing choices.',
    enemies: [
      [0, 3, 'soldier', true],
      [1, 0, 'soldier'],
      [1, 4, 'phantom'],
      [2, 1, 'bomber'],
      [2, 5, 'soldier'],
      [3, 2, 'soldier'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 3, 'broker'],
      [5, 0, 'bulwark'],
      [5, 2, 'lancer'],
      [5, 4, 'soldier'],
    ],
  },
  {
    name: 'Split Flank',
    difficulty: 2,
    notes: 'Wide army pressure with open centre lanes.',
    enemies: [
      [0, 1, 'soldier'],
      [0, 3, 'trickster'],
      [1, 0, 'soldier', true],
      [1, 4, 'soldier'],
      [3, 2, 'bomber'],
      [2, 5, 'soldier'],
      [3, 4, 'phantom'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 5, 'broker'],
      [5, 0, 'soldier'],
      [5, 2, 'lancer'],
      [5, 4, 'bulwark'],
    ],
  },
  {
    name: 'Diagonal Bait',
    difficulty: 1,
    notes: 'A clear ladder invites greed while flanks advance.',
    enemies: [
      [0, 3, 'soldier'],
      [1, 2, 'soldier', true],
      [1, 4, 'phantom'],
      [2, 1, 'soldier'],
      [3, 2, 'bomber'],
      [3, 4, 'soldier'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 3, 'broker'],
      [5, 0, 'lancer'],
      [5, 2, 'soldier'],
      [5, 4, 'bulwark'],
    ],
  },
  {
    name: 'King Pressure',
    difficulty: 2,
    notes: 'Enemy king anchors the top while the centre stays playable.',
    enemies: [
      [0, 1, 'soldier', true],
      [0, 3, 'soldier'],
      [1, 2, 'phantom'],
      [1, 4, 'soldier'],
      [3, 0, 'trickster'],
      [3, 2, 'bomber'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 5, 'soldier'],
      [5, 0, 'bulwark'],
      [5, 2, 'lancer'],
      [5, 4, 'broker'],
    ],
  },
  {
    name: 'Open Centre',
    difficulty: 1,
    notes: 'Sparse middle with safe repositioning and early capture routes.',
    enemies: [
      [0, 3, 'soldier', true],
      [1, 0, 'soldier'],
      [1, 4, 'soldier'],
      [2, 1, 'phantom'],
      [3, 2, 'bomber'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 3, 'broker'],
      [5, 0, 'soldier'],
      [5, 2, 'lancer'],
    ],
  },
  {
    name: 'Combo Ladder',
    difficulty: 2,
    notes: 'Three-step ladder potential without fully solving the board.',
    enemies: [
      [0, 3, 'soldier', true],
      [1, 0, 'soldier'],
      [1, 4, 'phantom'],
      [2, 1, 'soldier'],
      [2, 5, 'bomber'],
      [3, 2, 'soldier'],
      [3, 4, 'trickster'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 5, 'broker'],
      [5, 0, 'lancer'],
      [5, 2, 'bulwark'],
      [5, 4, 'soldier'],
    ],
  },
  {
    name: 'Wide Formation',
    difficulty: 1,
    notes: 'Broad readable pressure with open diagonal gaps.',
    enemies: [
      [0, 1, 'soldier'],
      [0, 3, 'soldier', true],
      [1, 0, 'phantom'],
      [1, 4, 'soldier'],
      [3, 2, 'bomber'],
      [3, 0, 'soldier'],
    ],
    players: [
      [4, 1, 'scout', true],
      [4, 3, 'broker'],
      [5, 0, 'bulwark'],
      [5, 2, 'lancer'],
      [5, 4, 'soldier'],
    ],
  },
];

export const REINFORCEMENT_PATTERNS = [
  { name: 'Triple Stagger', kind: 'ladder', cells: [[0, 1], [0, 5], [1, 2], [1, 4]] },
  { name: 'Diagonal Ladder', kind: 'ladder', cells: [[0, 1], [0, 3], [1, 2], [1, 4]] },
  { name: 'Zigzag Ladder', kind: 'ladder', cells: [[0, 3], [0, 1], [1, 4], [1, 2], [0, 5]] },
  { name: 'Fork Ladder', kind: 'ladder', cells: [[0, 3], [1, 2], [1, 4], [0, 1], [0, 5]] },
  { name: 'King Ladder', kind: 'ladder', cells: [[0, 1], [1, 2], [0, 5], [1, 4], [0, 3]] },
  { name: 'Sidewinder Ladder', kind: 'sidewinder', cells: [[0, 1], [0, 3], [0, 5], [1, 0], [1, 4]] },
  { name: 'Split Pair + Anchor', kind: 'pressure', cells: [[0, 1], [0, 5], [1, 2], [1, 4]] },
  { name: 'Wedge', kind: 'pressure', cells: [[0, 3], [0, 1], [0, 5], [1, 2], [1, 4]] },
  { name: 'Side Pressure', kind: 'pressure', cells: [[0, 5], [0, 3], [1, 4], [1, 2]] },
  { name: 'Combo Bait Triangle', kind: 'ladder', cells: [[0, 1], [0, 3], [0, 5], [1, 2], [1, 4]] },
];

export function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => null));
}

export function createPiece(id, owner, row, col, king = false, type = 'soldier') {
  return {
    id,
    owner,
    row,
    col,
    king,
    type,
    ...(type === 'bomber' ? { fuse: 3 } : {}),
  };
}

export function getStartingFormation(seed = 17) {
  return STARTING_FORMATIONS[seed % STARTING_FORMATIONS.length];
}

export function generateStartingBoard(seed = 17) {
  const formation = getStartingFormation(seed);
  const playerStarters = choosePlayerStarters(formation.players);
  return [
    ...formation.enemies.map(([row, col, type = 'soldier', king = false], index) =>
      createPiece(`e${index + 1}`, PLAYERS.enemy, row, col, king, type),
    ),
    ...playerStarters.map(([row, col, type = 'soldier', king = false], index) =>
      createPiece(`p${index + 1}`, PLAYERS.player, row, col, king, type),
    ),
  ];
}

function choosePlayerStarters(players) {
  const scout = players.find(([, , type]) => type === 'scout') ?? players[0];
  const tool = players.find(([, , type]) => type === 'lancer') ?? players.find(([, , type]) => type === 'broker') ?? players[1];
  const power =
    players.find((piece) => piece[3] === true && piece !== scout && piece !== tool) ??
    players.find(([, , type]) => ['broker', 'bulwark'].includes(type) && type !== tool?.[2]) ??
    players.find((piece) => piece !== scout && piece !== tool) ??
    players[2];

  return [scout, tool, power].filter(Boolean).slice(0, 3);
}

export function createStartingPieces(seed = 17) {
  return generateStartingBoard(seed);
}

export function buildBoard(pieces) {
  const board = createEmptyBoard();
  pieces.forEach((piece) => {
    if (isInsideBoard(piece.row, piece.col)) {
      board[piece.row][piece.col] = piece;
    }
  });
  return board;
}

export function isInsideBoard(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

export function getPieceAt(pieces, row, col) {
  return pieces.find((piece) => piece.row === row && piece.col === col) ?? null;
}

export function getPieceById(pieces, pieceId) {
  return pieces.find((piece) => piece.id === pieceId) ?? null;
}

export function clonePieces(pieces) {
  return pieces.map((piece) => ({ ...piece }));
}
