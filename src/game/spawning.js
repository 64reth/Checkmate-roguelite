import { BOARD_SIZE, PLAYERS } from './constants.js';
import { REINFORCEMENT_PATTERNS, createPiece, getPieceAt } from './board.js';
import { getCapturesForPiece, getLegalMovesForOwner } from './rules.js';
import { hasPerk } from './perks.js';
import { nextSeed } from './rng.js';
import { getReinforcementCoinReward, getSurvivalCoinBonus, hasRelic } from './shop.js';
import { evaluateChainOpportunity } from './chainResolver.js';

const DEFAULT_ENEMY_CAP = 8;
const BACK_ROW = 0;
const FALLBACK_SPAWN_ROW = 1;

const COMBO_FIRST_PATTERNS = [
  {
    name: 'Back Row Triple',
    kind: 'ladder',
    cells: [[0, 1], [0, 3], [0, 5], [1, 0], [1, 2], [1, 4]],
  },
  {
    name: 'Left Stair Ladder',
    kind: 'ladder',
    cells: [[0, 1], [0, 3], [0, 5], [1, 2], [1, 4]],
  },
  {
    name: 'Right Stair Ladder',
    kind: 'ladder',
    cells: [[0, 5], [0, 3], [0, 1], [1, 4], [1, 2]],
  },
  {
    name: 'Wide Combo Gate',
    kind: 'ladder',
    cells: [[0, 1], [0, 5], [0, 3], [1, 0], [1, 4]],
  },
  {
    name: 'Centre Bait Ladder',
    kind: 'ladder',
    cells: [[0, 3], [0, 1], [0, 5], [1, 2], [1, 4]],
  },
];

export function createSpawnState() {
  const wave = 1;
  return {
    wave,
    formationsThisWave: getFormationsForWave(wave),
    formationsSpawned: 0,
    activeFormationId: null,
    formationKills: 0,
    pressure: 1,
    recentChain: 0,
    enemyCap: DEFAULT_ENEMY_CAP,
    spawnSeed: 17,
    enemiesSpawned: 0,
    lastSpawnTurn: 0,
    queuedReinforcements: 0,
    reinforcementDelay: 0,
    awaitingReinforcementWave: false,
    frontlineAdvances: 0,
    lowChainStreak: 0,
    turnsSinceTripleOpportunity: 0,
    lastChainOpportunity: 0,
    kingMoveMemory: {},
  };
}

export function shouldSpawnWave(state) {
  if (state.phase !== 'playing') return false;
  return !state.run.activeFormationId && (state.run.formationsSpawned ?? 0) < getFormationsForWave(state.run.wave ?? 1);
}

export function queueComboReinforcements(state, captureCount) {
  const queued = getComboReinforcementCount(captureCount);
  if (queued === 0) return state;


  return {
    ...state,
    run: {
      ...state.run,
      queuedReinforcements: Math.min(6, (state.run.queuedReinforcements ?? 0) + queued),
      reinforcementDelay: Math.max(state.run.reinforcementDelay ?? 0, 1),
      pressure: captureCount >= 4 ? Math.min(12, state.run.pressure + 1) : state.run.pressure,
    },
    messageAddOn: `${state.messageAddOn ?? ''} Reinforcements answer the chain.`,
  };
}

export function spawnPressureWave(state) {
  const run = state.run;
  const enemyCount = state.pieces.filter((piece) => piece.owner === PLAYERS.enemy).length;
  const enemyCap = getEnemyCap(run);
  const nextFormationNumber = (run.formationsSpawned ?? 0) + 1;
  const formationsThisWave = run.formationsThisWave ?? getFormationsForWave(run.wave ?? 1);
  const formationId = `w${run.wave}-f${nextFormationNumber}`;
  const effectiveEnemyCap = enemyCap + 5;
  const spawnBudget = Math.max(3, effectiveEnemyCap - enemyCount);
  const opportunityBefore = evaluateChainOpportunity(state);
  const wantsLadder = shouldBiasTowardLadder(run, opportunityBefore);
  const targetSpawnCount = Math.min(spawnBudget, getFormationSpawnCount(run, nextFormationNumber));
  let pieces = advanceFrontline(state.pieces, run, Math.min(2, 1 + Math.floor(run.pressure / 5)));
  let seed = run.spawnSeed;
  let spawned = 0;
  const pattern = chooseReinforcementPattern(run, seed, wantsLadder);
  const topCells = getPatternCells(pattern, BACK_ROW);
  const fallbackCells = getPatternCells(pattern, FALLBACK_SPAWN_ROW);
  pieces = clearSpawnLanes(pieces, [...topCells, ...fallbackCells]);

  if (targetSpawnCount > 0 && nextFormationNumber === 1 && hasPerk(run, 'red-carpet') && !getPieceAt(pieces, BACK_ROW, 3)) {
    const baitPieces = [{ ...createPiece(`bait-${run.wave}`, PLAYERS.enemy, BACK_ROW, 3), formationId }, ...pieces];
    if (playerHasMove(baitPieces)) {
      pieces = baitPieces;
      spawned += 1;
    }
  }

  ({ pieces, spawned, seed } = spawnFromCells(pieces, run, topCells, targetSpawnCount, spawned, seed, {
    formationId,
  }));

  if (spawned < targetSpawnCount) {
    pieces = advanceFrontline(pieces, run, 1);
    ({ pieces, spawned, seed } = spawnFromCells(pieces, run, topCells, targetSpawnCount, spawned, seed, {
      formationId,
    }));
  }

  if (spawned < targetSpawnCount) {
    pieces = advanceFrontline(pieces, run, 1);
    ({ pieces, spawned, seed } = spawnFromCells(pieces, run, fallbackCells, targetSpawnCount, spawned, seed, {
      formationId,
    }));
  }

  const survivalCoins = spawned > 0 ? getSurvivalCoinBonus() : 0;
  const swarmTaxCoins = spawned > 0 ? getReinforcementCoinReward(run, spawned) : 0;
  const coinMessage = survivalCoins + swarmTaxCoins > 0 ? ` +${survivalCoins + swarmTaxCoins} coins.` : '';
  const opportunityAfter = evaluateChainOpportunity({ ...state, pieces, run });
  const lowChainStreak = opportunityAfter.longestChain < 2 ? (run.lowChainStreak ?? 0) + 1 : 0;
  const turnsSinceTripleOpportunity = opportunityAfter.hasTriple ? 0 : (run.turnsSinceTripleOpportunity ?? 0) + 1;

  return {
    ...state,
    pieces,
    voidCells: [],
    run: {
      ...run,
      formationsThisWave,
      formationsSpawned: spawned > 0 ? Math.min(formationsThisWave, nextFormationNumber) : run.formationsSpawned ?? 0,
      activeFormationId: spawned > 0 ? formationId : null,
      formationKills: 0,
      pressure: Math.min(12, run.pressure + (spawned >= 4 ? 1 : 0)),
      spawnSeed: seed,
      enemiesSpawned: run.enemiesSpawned + spawned,
      lastSpawnTurn: state.turnsLeft,
      frontlineAdvances: (run.frontlineAdvances ?? 0) + 1,
      coins: (run.coins ?? 0) + survivalCoins + swarmTaxCoins,
      backlineSavedThisWave: false,
      lowChainStreak,
      turnsSinceTripleOpportunity,
      lastChainOpportunity: opportunityAfter.longestChain,
      queuedReinforcements: 0,
      reinforcementDelay: 0,
      awaitingReinforcementWave: false,
      reinforcementPattern: pattern.name,
    },
    message:
      spawned > 0
        ? `${state.message} Formation ${nextFormationNumber}/${formationsThisWave}: ${pattern.name} enters from the back row.${coinMessage}`
        : `${state.message} The frontline advances.${coinMessage}`,
    messageAddOn:
      spawned > 0
        ? `${state.messageAddOn ?? ''} Formation ${nextFormationNumber}/${formationsThisWave}: ${pattern.name} enters from the back row.${coinMessage}`
        : `${state.messageAddOn ?? ''} The frontline advances.${coinMessage}`,
  };
}

export function getFormationsForWave(wave = 1) {
  if (wave <= 1) return 3;
  if (wave === 2) return 4;
  if (wave === 3) return 5;
  return Math.min(12, Math.floor(3 + wave * 0.8 + Math.pow(wave, 1.12)));
}

export function isFormationBroken(state) {
  const activeFormationId = state.run.activeFormationId;
  if (!activeFormationId) return false;

  const formationEnemies = state.pieces.filter((piece) => piece.owner === PLAYERS.enemy && piece.formationId === activeFormationId);
  const formationSoldiers = formationEnemies.filter((piece) => !piece.king);
  return formationEnemies.length === 0 || formationSoldiers.length < 2 || (state.run.formationKills ?? 0) >= 3;
}

export function hasWaveFormationsRemaining(run = {}) {
  return (run.formationsSpawned ?? 0) < (run.formationsThisWave ?? getFormationsForWave(run.wave ?? 1));
}

export function getEnemyCap(run = {}) {
  return run.enemyCap ?? DEFAULT_ENEMY_CAP;
}

export function rescuePlayerLock(state) {
  if (getLegalMovesForOwner(state.pieces, PLAYERS.player).length > 0) return state;

  const enemies = state.pieces
    .filter((piece) => piece.owner === PLAYERS.enemy)
    .sort((a, b) => getEnemySortIndex(b.id) - getEnemySortIndex(a.id));

  for (const enemy of enemies) {
    const pieces = state.pieces.filter((piece) => piece.id !== enemy.id);
    if (getLegalMovesForOwner(pieces, PLAYERS.player).length > 0) {
      return {
        ...state,
        pieces,
        message: 'The crush opens a seam. One reinforcement falls back.',
      };
    }
  }

  return state;
}

export function getCrushThreatCells(pieces) {
  return pieces
    .filter(isBasicEnemySoldier)
    .map((soldier) => ({ row: soldier.row + 1, col: soldier.col, sourceId: soldier.id }))
    .filter((cell) => cell.row >= 0 && cell.row < BOARD_SIZE)
    .filter((cell) => getPieceAt(pieces, cell.row, cell.col)?.owner === PLAYERS.player);
}

function getComboReinforcementCount(captureCount) {
  if (captureCount >= 4) return 5;
  if (captureCount >= 3) return 4;
  return 3;
}

function getFormationSpawnCount(run, formationNumber) {
  if ((run.lastChainOpportunity ?? 0) >= 4) return 3;
  if ((run.wave ?? 1) >= 4 || formationNumber >= 4 || (run.recentChain ?? 0) >= 3) return 4;
  return 3;
}

function spawnFromCells(pieces, run, cells, targetSpawnCount, spawned, seed, options = {}) {
  let nextPieces = pieces;
  let nextSeed = seed;
  let nextSpawned = spawned;
  const candidates = cells
    .filter((cell) => !getPieceAt(nextPieces, cell.row, cell.col))
    .map((cell) => ({
      ...cell,
      score: patternPriority(cell) + directedScore(nextPieces, cell, run, nextSpawned) + seededNoise(nextSeed, cell),
    }))
    .sort((a, b) => b.score - a.score || a.row - b.row || a.col - b.col);

  for (const cell of candidates) {
    if (nextSpawned >= targetSpawnCount) break;
    const type = 'soldier';
    const candidatePieces = [
      ...nextPieces,
      {
        ...createPiece(`w${run.wave}-e${run.enemiesSpawned + nextSpawned + 1}`, PLAYERS.enemy, cell.row, cell.col, false, type),
        formationId: options.formationId,
      },
    ];
    nextSeed = nextSeedValue(nextSeed);
    if (!playerHasMove(candidatePieces)) continue;
    nextPieces = candidatePieces;
    nextSpawned += 1;
  }

  return { pieces: nextPieces, spawned: nextSpawned, seed: nextSeed };
}

function chooseReinforcementPattern(run, seed, wantsLadder) {
  const hasSidewinder = hasRelic(run, 'sidewinder');

  // Combo-first rule:
  // Most reinforcements should be authored ladder-style formations.
  // Randomness chooses the template; it should not scramble the puzzle.
  if (wantsLadder || (run.lowChainStreak ?? 0) > 0 || seed % 100 < 75) {
    return COMBO_FIRST_PATTERNS[seed % COMBO_FIRST_PATTERNS.length];
  }

  const pool = REINFORCEMENT_PATTERNS.filter((pattern) => {
    if (pattern.kind === 'sidewinder') return hasSidewinder;
    return pattern.kind === 'ladder' || pattern.kind === 'formation';
  });

  const choices = pool.length > 0 ? pool : COMBO_FIRST_PATTERNS;
  return choices[seed % choices.length];
}

function shouldBiasTowardLadder(run, opportunity) {
  if (opportunity.hasHuge) return false;

  // If the player cannot see at least a double-chain soon,
  // the next formation should actively help construct one.
  if (opportunity.longestChain < 2) return true;
  if (!opportunity.hasTriple && (run.turnsSinceTripleOpportunity ?? 0) >= 1) return true;
  if ((run.recentChain ?? 0) >= 2) return true;

  return false;
}

function getPatternCells(pattern, row) {
  const cells = pattern.cells
    .filter(([cellRow, col]) => cellRow === row && col >= 0 && col < BOARD_SIZE)
    .map(([cellRow, col], index) => ({ row: cellRow, col, patternOrder: index }));
  const seen = new Set(cells.map((cell) => `${cell.row},${cell.col}`));

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    if ((row + col) % 2 === 0) continue;
    const key = `${row},${col}`;
    if (!seen.has(key)) cells.push({ row, col, patternOrder: 20 + col });
  }

  return cells;
}

function clearSpawnLanes(pieces, cells) {
  let nextPieces = pieces;

  cells.forEach((cell) => {
    const blocker = getPieceAt(nextPieces, cell.row, cell.col);
    if (!blocker || blocker.owner !== PLAYERS.enemy) return;
    const target = getLaneClearTarget(nextPieces, blocker);
    if (!target) return;
    nextPieces = nextPieces.map((piece) => (piece.id === blocker.id ? { ...piece, row: target.row, col: target.col } : piece));
  });

  return nextPieces;
}

function getLaneClearTarget(pieces, piece) {
  const candidates = [
    { row: piece.row + 1, col: piece.col },
    { row: piece.row + 1, col: piece.col - 1 },
    { row: piece.row + 1, col: piece.col + 1 },
    { row: piece.row + 2, col: piece.col },
  ];

  return candidates.find(
    (cell) =>
      cell.row >= 0 &&
      cell.row < BOARD_SIZE &&
      cell.col >= 0 &&
      cell.col < BOARD_SIZE &&
      !getPieceAt(pieces, cell.row, cell.col),
  );
}

function patternPriority(cell) {
  if (typeof cell.patternOrder !== 'number') return 0;
  return 1000 - cell.patternOrder * 25;
}

function directedScore(pieces, cell, run, index) {
  const candidatePieces = [...pieces, createPiece('spawn-test', PLAYERS.enemy, cell.row, cell.col)];
  const comboHooks = countPlayerCaptureHooks(candidatePieces);
  const staggerBonus = createsStaggerLane(candidatePieces, cell) ? 12 : 0;
  const topReadability = (FALLBACK_SPAWN_ROW - cell.row) * 4;
  const centerLane = Math.abs(2.5 - cell.col) < 1.5 ? 4 : 0;
  const fillPattern = (cell.col + run.wave + index) % 2 === 0 ? 3 : 0;

  const comboWeight = run.recentChain >= 3 ? 11 : 7;
  return comboHooks * comboWeight + staggerBonus + topReadability + centerLane + fillPattern;
}

function advanceFrontline(pieces, run, maxMoves) {
  let nextPieces = pieces;
  let movesMade = 0;

  while (movesMade < maxMoves) {
    const candidates = nextPieces
      .filter((piece) => piece.owner === PLAYERS.enemy && piece.row < BOARD_SIZE - 2)
      .flatMap((piece) => [
        { piece, row: piece.row + 1, col: piece.col - 1 },
        { piece, row: piece.row + 1, col: piece.col + 1 },
      ])
      .filter((move) => move.col >= 0 && move.col < BOARD_SIZE && !getPieceAt(nextPieces, move.row, move.col))
      .map((move) => {
        const moved = nextPieces.map((piece) => (piece.id === move.piece.id ? { ...piece, row: move.row, col: move.col } : piece));
        return {
          ...move,
          moved,
          score: countPlayerCaptureHooks(moved) * 8 + (createsStaggerLane(moved, move) ? 10 : 0) + move.row + seededNoise(run.spawnSeed, move),
        };
      })
      .filter((move) => getLegalMovesForOwner(move.moved, PLAYERS.player).length > 0)
      .sort((a, b) => b.score - a.score || b.row - a.row || a.col - b.col);

    if (candidates.length === 0) break;
    nextPieces = candidates[0].moved;
    movesMade += 1;
  }

  return nextPieces;
}

function playerHasMove(pieces) {
  return getLegalMovesForOwner(pieces, PLAYERS.player).length > 0;
}

function getEnemySortIndex(pieceId) {
  const match = pieceId.match(/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function countPlayerCaptureHooks(pieces) {
  return pieces
    .filter((piece) => piece.owner === PLAYERS.player)
    .reduce((sum, piece) => sum + getCapturesForPiece(pieces, piece).length, 0);
}

function createsStaggerLane(pieces, cell) {
  const enemyCells = new Set(pieces.filter((piece) => piece.owner === PLAYERS.enemy).map((piece) => `${piece.row},${piece.col}`));
  return (
    enemyCells.has(`${cell.row + 2},${cell.col + 2}`) ||
    enemyCells.has(`${cell.row + 2},${cell.col - 2}`) ||
    enemyCells.has(`${cell.row - 2},${cell.col + 2}`) ||
    enemyCells.has(`${cell.row - 2},${cell.col - 2}`)
  );
}

function seededNoise(seed, cell) {
  return (seed * (cell.row + 5) * (cell.col + 7)) % 17;
}

function nextSeedValue(seed) {
  return nextSeed(seed);
}

export function advanceEnemySoldiersAfterPlayerTurn(state) {
  let pieces = state.pieces.map((piece) => ({ ...piece }));
  let crushes = 0;
  let shieldBreaks = 0;

  const soldiers = pieces
    .filter((piece) => piece.owner === PLAYERS.enemy && !piece.king)
    .sort((a, b) => b.row - a.row);

  for (const soldier of soldiers) {
    const liveSoldier = pieces.find((piece) => piece.id === soldier.id);
    if (!liveSoldier) continue;

    if (liveSoldier.row >= BOARD_SIZE - 1) {
      liveSoldier.king = true;
      liveSoldier.promotedByPressure = true;
      continue;
    }

    const targetRow = liveSoldier.row + 1;
    const occupant = pieces.find((piece) => piece.id !== liveSoldier.id && piece.row === targetRow && piece.col === liveSoldier.col);

    if (occupant?.owner === PLAYERS.player && isBasicEnemySoldier(liveSoldier)) {
      if (occupant.shielded) {
        pieces = pieces.map((piece) => (piece.id === occupant.id ? { ...piece, shielded: false, shieldFlash: true } : piece));
        shieldBreaks += 1;
      } else {
        pieces = pieces
          .filter((piece) => piece.id !== occupant.id)
          .map((piece) => (piece.id === liveSoldier.id ? { ...piece, row: targetRow, col: liveSoldier.col, crushFlash: true } : piece));
        crushes += 1;
      }
      continue;
    }

    if (!occupant) {
      liveSoldier.row = targetRow;
    }

    if (liveSoldier.row >= BOARD_SIZE - 1) {
      liveSoldier.king = true;
      liveSoldier.promotedByPressure = true;
    }
  }

  return {
    ...state,
    pieces,
    voidCells: [],
    message: `${state.message} Enemy soldiers advance.${shieldBreaks > 0 ? ` ${shieldBreaks} shield blocked the crush.` : ''}${crushes > 0 ? ` ${crushes} piece crushed by basic soldiers.` : ''}`,
  };
}

function isBasicEnemySoldier(piece) {
  return piece?.owner === PLAYERS.enemy && !piece.king && (piece.type ?? 'soldier') === 'soldier';
}
