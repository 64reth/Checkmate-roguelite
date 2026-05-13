import { BOARD_SIZE, PLAYERS } from './constants.js';
import { createPiece, getPieceAt } from './board.js';
import { getPieceType } from './pieceTypes.js';
import { createShopRunState, hasRelic } from './shop.js';
import { createProgressionRunState } from './progression.js';

export const STARTER_PERKS = [
  {
    id: 'chain-reactor',
    name: 'Chain Reactor',
    hook: 'score',
    text: '3x+ captures score double and feed pressure-momentum harder.',
  },
  {
    id: 'blood-compass',
    name: 'Blood Compass',
    hook: 'rules',
    text: 'After your first capture in a chain, non-kings may capture backward.',
  },
  {
    id: 'vault-gear',
    name: 'Vault Gear',
    hook: 'rules',
    text: 'Captures may land one tile deeper if the extended landing is open.',
  },
  {
    id: 'crown-spark',
    name: 'Crown Spark',
    hook: 'combo',
    text: 'The piece that hits 2x in a chain is crowned immediately.',
  },
  {
    id: 'overkill',
    name: 'Overkill',
    hook: 'board',
    text: 'At 3x+, landing beside an enemy destroys one extra adjacent target.',
  },
  {
    id: 'momentum-bank',
    name: 'Momentum Bank',
    hook: 'tempo',
    text: 'Your first 2x+ capture each wave calms pressure and banks momentum.',
  },
  {
    id: 'hunter-mark',
    name: 'Hunter Mark',
    hook: 'combo',
    text: 'The first player capture each wave starts at 2x instead of 1x.',
  },
  {
    id: 'red-carpet',
    name: 'Red Carpet',
    hook: 'setup',
    text: 'Every wave starts with a bait enemy in the chain lane.',
  },
  {
    id: 'edge-lord',
    name: 'Edge Lord',
    hook: 'score',
    text: 'Captures that land on an edge grant +35 score and glow harder.',
  },
  {
    id: 'last-stand',
    name: 'Last Stand',
    hook: 'risk',
    text: 'When you have one ally left, that piece captures like a king.',
  },
];

export function createRunState(seed = 17) {
  return {
    ...createShopRunState(),
    ...createProgressionRunState(),
    encounter: 1,
    wave: 1,
    wavesCleared: 0,
    lastRewardWave: 0,
    pressure: 1,
    momentum: 0,
    recentChain: 0,
    enemyCap: 8,
    spawnSeed: seed,
    enemiesSpawned: 6,
    lastSpawnTurn: 0,
    queuedReinforcements: 0,
    reinforcementDelay: 0,
    awaitingReinforcementWave: false,
    frontlineAdvances: 0,
    lowChainStreak: 0,
    turnsSinceTripleOpportunity: 0,
    lastChainOpportunity: 0,
    formationsThisWave: 3,
    formationsSpawned: 0,
    activeFormationId: null,
    formationKills: 0,
    kingMoveMemory: {},
    formationName: null,
    reinforcementPattern: null,
    perks: [],
    perkChoices: [],
    claimedTurnRefund: false,
    firstCaptureTaken: false,
  };
}

export function getPerkById(perkId) {
  return STARTER_PERKS.find((perk) => perk.id === perkId) ?? null;
}

export function hasPerk(run, perkId) {
  return (run.perks ?? []).includes(perkId);
}

export function createPerkChoices(run, count = 3) {
  const owned = new Set(run.perks);
  const available = STARTER_PERKS.filter((perk) => !owned.has(perk.id));
  const shuffled = seededShuffle(available, run.encounter * 97 + run.perks.length * 31);
  return shuffled.slice(0, count).map((perk) => perk.id);
}

export function getRuleModifiers(state) {
  const run = state.run ?? createRunState();
  const playerPieces = state.pieces.filter((piece) => piece.owner === PLAYERS.player);

  return {
    comboLevel: state.combo.current,
    bloodCompass: hasPerk(run, 'blood-compass'),
    vaultGear: hasPerk(run, 'vault-gear'),
    lastStand: hasPerk(run, 'last-stand') && playerPieces.length === 1,
    voidCells: state.voidCells ?? [],
  };
}

export function getCaptureScore(baseScore, state, move, comboLevel) {
  let score = baseScore;
  const mover = state.pieces.find((piece) => piece.id === move.pieceId);
  score += getPieceType(mover?.type).captureScoreBonus ?? 0;

  if (hasPerk(state.run, 'chain-reactor') && comboLevel >= 3) {
    score *= 2;
  }

  if (hasRelic(state.run, 'blood-interest') && comboLevel >= 2) {
    score = Math.floor(score * 1.25);
  }

  if (hasRelic(state.run, 'crownbreaker')) {
    const captured = state.pieces.find((piece) => piece.id === move.capturedPieceId);
    if (captured?.owner === PLAYERS.enemy && captured.king) score += 120;
  }

  if (hasPerk(state.run, 'edge-lord') && isEdge(move.to.row, move.to.col)) {
    score += 35;
  }

  return score;
}

export function getComboStartBonus(state) {
  return hasPerk(state.run, 'hunter-mark') && !state.run.firstCaptureTaken ? 1 : 0;
}

export function getSpecialCaptureBonus(capturedPiece) {
  if (capturedPiece?.type === 'titan') return 1;
  return 0;
}

export function applyAfterCapturePerks(state, move, comboLevel, capturedPiece = null) {
  let pieces = state.pieces;
  let messageAddOn = '';
  let run = {
    ...state.run,
    firstCaptureTaken: true,
    momentum: Math.min(20, state.run.momentum + 1 + Math.floor(comboLevel / 2)),
  };
  let turnsLeft = state.turnsLeft;

  if (capturedPiece?.type === 'phantom') {
    run = { ...run, momentum: Math.min(20, run.momentum + 2) };
    messageAddOn = `${messageAddOn} Phantom energy sustains momentum.`;
  }

  if (capturedPiece?.type === 'titan') {
    messageAddOn = `${messageAddOn} Titan cracked for bonus combo.`;
  }

  if (capturedPiece?.type === 'trickster') {
    pieces = nudgeRandomEnemy(pieces, run.spawnSeed);
    run = { ...run, spawnSeed: (run.spawnSeed * 7 + 11) % 9973 };
    messageAddOn = `${messageAddOn} Trickster shuffles the board.`;
  }

  if (hasPerk(run, 'crown-spark') && comboLevel >= 2) {
    pieces = pieces.map((piece) => (piece.id === move.pieceId && piece.owner === PLAYERS.player ? { ...piece, king: true } : piece));
    messageAddOn = ' Crown Spark ignites.';
  }

  if (hasPerk(run, 'overkill') && comboLevel >= 3) {
    const target = findAdjacentEnemy(pieces, move.to.row, move.to.col);
    if (target) {
      pieces = pieces.filter((piece) => piece.id !== target.id);
      messageAddOn = `${messageAddOn} Overkill deletes ${target.id.toUpperCase()}.`;
    }
  }

  if (hasPerk(run, 'momentum-bank') && comboLevel >= 2 && !run.claimedTurnRefund) {
    run = { ...run, claimedTurnRefund: true, pressure: Math.max(1, run.pressure - 1), momentum: Math.min(20, run.momentum + 2) };
    messageAddOn = `${messageAddOn} Momentum banked.`;
  }

  return {
    ...state,
    pieces,
    run,
    turnsLeft,
    messageAddOn,
  };
}

export function applyEncounterSetup(pieces, run) {
  if (!hasPerk(run, 'red-carpet')) return pieces;
  if (getPieceAt(pieces, 0, 3)) return pieces;

  return [...pieces, createPiece(`bait-${run.wave}`, PLAYERS.enemy, 0, 3)];
}

function findAdjacentEnemy(pieces, row, col) {
  return findAdjacentEnemies(pieces, row, col)[0];
}

function findAdjacentEnemies(pieces, row, col) {
  const offsets = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];

  return offsets
    .map(([rowOffset, colOffset]) => getPieceAt(pieces, row + rowOffset, col + colOffset))
    .filter((piece) => piece?.owner === PLAYERS.enemy);
}

function nudgeRandomEnemy(pieces, seed) {
  const enemy = pieces.filter((piece) => piece.owner === PLAYERS.enemy)[seed % Math.max(1, pieces.filter((piece) => piece.owner === PLAYERS.enemy).length)];
  if (!enemy) return pieces;

  const offsets = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  const offset = offsets[seed % offsets.length];
  const row = enemy.row + offset[0];
  const col = enemy.col + offset[1];

  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE || getPieceAt(pieces, row, col)) return pieces;
  return pieces.map((piece) => (piece.id === enemy.id ? { ...piece, row, col } : piece));
}

function isEdge(row, col) {
  return row === 0 || col === 0 || row === BOARD_SIZE - 1 || col === BOARD_SIZE - 1;
}

function seededShuffle(items, seed) {
  const nextItems = [...items];
  let value = seed;

  for (let index = nextItems.length - 1; index > 0; index -= 1) {
    value = (value * 9301 + 49297) % 233280;
    const swapIndex = value % (index + 1);
    [nextItems[index], nextItems[swapIndex]] = [nextItems[swapIndex], nextItems[index]];
  }

  return nextItems;
}
