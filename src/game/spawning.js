import { BOARD_SIZE, PLAYERS } from './constants.js';
import { REINFORCEMENT_PATTERNS, createPiece, getPieceAt } from './board.js';
import { getCapturesForPiece, getLegalMovesForOwner } from './rules.js';
import { hasPerk } from './perks.js';
import { nextSeed } from './rng.js';
import { getReinforcementCoinReward, getSurvivalCoinBonus, hasRelic } from './shop.js';
import { evaluateChainOpportunity } from './chainResolver.js';

const SPECIAL_TYPES = ['bomber', 'phantom', 'titan', 'trickster'];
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
  return {
    wave: 1,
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
  };
}

export function shouldSpawnWave(state) {
  const enemyCount = state.pieces.filter((piece) => piece.owner === PLAYERS.enemy).length;
  const playerCount = state.pieces.filter((piece) => piece.owner === PLAYERS.player).length;
  const queuedReady = (state.run.queuedReinforcements ?? 0) > 0 && (state.run.reinforcementDelay ?? 0) <= 0;
  const soldierCount = state.pieces.filter(
  (piece) => piece.owner === PLAYERS.enemy && !piece.king,
).length;

const kingCount = state.pieces.filter(
  (piece) => piece.owner === PLAYERS.enemy && piece.king,
).length;

// Kings are hunters, not formation fuel.
// If the board has mostly kings, allow new soldier formations to spawn
// so combo momentum does not die.
const needsComboFuel = soldierCount < 3 && kingCount > 0;

if (enemyCount >= getEnemyCap(state.run) && !needsComboFuel) return false;
if (enemyCount - playerCount > 2 && !needsComboFuel) return false;
if (isBoardDense(state.pieces) && !needsComboFuel) return false;
  if (queuedReady) return true;
  if (enemyCount > 0 && state.run.lastSpawnTurn === state.turnsLeft) return false;
  const dueByCadence = state.turnsLeft - state.run.lastSpawnTurn >= getSpawnCadence(state.run);
  return enemyCount === 0 || dueByCadence;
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
  const playerCount = state.pieces.filter((piece) => piece.owner === PLAYERS.player).length;
  const waveCleared = enemyCount === 0;
  const enemyCap = getEnemyCap(run);
  const soldierCount = state.pieces.filter(
  (piece) => piece.owner === PLAYERS.enemy && !piece.king,
).length;

const kingCount = state.pieces.filter(
  (piece) => piece.owner === PLAYERS.enemy && piece.king,
).length;

const needsComboFuel = soldierCount < 3 && kingCount > 0;

// Allow formations to keep spawning when the board has become hunter-heavy.
const effectiveEnemyCap = needsComboFuel ? enemyCap + 3 : enemyCap;
const spawnBudget = Math.max(0, effectiveEnemyCap - enemyCount);
  const queuedReady = (run.queuedReinforcements ?? 0) > 0 && (run.reinforcementDelay ?? 0) <= 0;
  const pressureLocked = enemyCount - playerCount > 2 || isBoardDense(state.pieces) || dangerLineCrowded(state.pieces);
  const opportunityBefore = evaluateChainOpportunity(state);
  const wantsLadder = shouldBiasTowardLadder(run, opportunityBefore);
  const targetSpawnCount = pressureLocked ? 0 : Math.min(spawnBudget, queuedReady ? run.queuedReinforcements : getSpawnCount(run, waveCleared, playerCount));
  let pieces = advanceFrontline(state.pieces, run, Math.min(3, 1 + Math.floor(run.pressure / 4)));
  let seed = run.spawnSeed;
  let spawned = 0;
  const pattern = chooseReinforcementPattern(run, seed, wantsLadder);
  const topCells = getPatternCells(pattern, BACK_ROW);
  const fallbackCells = getPatternCells(pattern, FALLBACK_SPAWN_ROW);

  if (targetSpawnCount > 0 && waveCleared && hasPerk(run, 'red-carpet') && !getPieceAt(pieces, BACK_ROW, 3)) {
    const baitPieces = [...pieces, createPiece(`bait-${run.wave}`, PLAYERS.enemy, BACK_ROW, 3)];
    if (playerHasMove(baitPieces)) {
      pieces = baitPieces;
      spawned += 1;
    }
  }

  ({ pieces, spawned, seed } = spawnFromCells(pieces, run, topCells, targetSpawnCount, spawned, seed));

  if (spawned < targetSpawnCount) {
    pieces = advanceFrontline(pieces, run, 1);
    ({ pieces, spawned, seed } = spawnFromCells(pieces, run, topCells, targetSpawnCount, spawned, seed));
  }

  if (spawned < targetSpawnCount) {
    pieces = advanceFrontline(pieces, run, 1);
    ({ pieces, spawned, seed } = spawnFromCells(pieces, run, fallbackCells, targetSpawnCount, spawned, seed));
  }

  const wave = run.wave + (waveCleared ? 1 : 0);
  const remainingQueued = Math.max(0, (run.queuedReinforcements ?? 0) - (queuedReady ? spawned : 0));
  const delayedQueued = queuedReady && remainingQueued > 0 && spawned < targetSpawnCount;
  const survivalCoins = spawned > 0 || waveCleared ? getSurvivalCoinBonus() : 0;
  const swarmTaxCoins = spawned > 0 ? getReinforcementCoinReward(run, spawned) : 0;
  const coinMessage = survivalCoins + swarmTaxCoins > 0 ? ` +${survivalCoins + swarmTaxCoins} coins.` : '';
  const opportunityAfter = evaluateChainOpportunity({ ...state, pieces, run });
  const lowChainStreak = opportunityAfter.longestChain < 2 ? (run.lowChainStreak ?? 0) + 1 : 0;
  const turnsSinceTripleOpportunity = opportunityAfter.hasTriple ? 0 : (run.turnsSinceTripleOpportunity ?? 0) + 1;

    pieces = ensureEnemyCommander(pieces, run);

  return {
    ...state,
    pieces,
    run: {
      ...run,
      wave,
      pressure: Math.min(12, run.pressure + (waveCleared && run.recentChain >= 3 ? 1 : 0)),
      spawnSeed: seed,
      enemiesSpawned: run.enemiesSpawned + spawned,
      lastSpawnTurn: state.turnsLeft,
      frontlineAdvances: (run.frontlineAdvances ?? 0) + 1,
      coins: (run.coins ?? 0) + survivalCoins + swarmTaxCoins,
      firstDeploymentThisWave: false,
      backlineSavedThisWave: false,
      lowChainStreak,
      turnsSinceTripleOpportunity,
      lastChainOpportunity: opportunityAfter.longestChain,
      queuedReinforcements: remainingQueued,
      reinforcementDelay: delayedQueued ? 1 : Math.max(0, run.reinforcementDelay ?? 0),
      awaitingReinforcementWave: false,
      reinforcementPattern: pattern.name,
    },
    message: spawned > 0 ? `${state.message} ${pattern.name} reinforcements enter from the back row.${coinMessage}` : `${state.message} The frontline advances.${coinMessage}`,
    messageAddOn:
      spawned > 0
        ? `${state.messageAddOn ?? ''} ${pattern.name} reinforcements enter from the back row.${coinMessage}`
        : `${state.messageAddOn ?? ''} The frontline advances.${coinMessage}`,
  };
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

function getSpawnCadence(run) {
  if (run.wave >= 7 || run.pressure >= 9) return 2;
  if (run.wave >= 4 || run.pressure >= 5) return 3;
  return 3;
}

function getSpawnCount(run, waveCleared, playerCount) {
  if (playerCount <= 1) return waveCleared ? 2 : 0;

  // Keep reinforcements formation-sized and predictable.
  // The goal is combo fuel, not random flood pressure.
  if ((run.lastChainOpportunity ?? 0) >= 4) return 3;
  if (run.wave >= 5 || run.recentChain >= 3) return 4;
  return 3;
}

function getComboReinforcementCount(captureCount) {
  if (captureCount >= 4) return 5;
  if (captureCount >= 3) return 4;
  return 3;
}

function spawnFromCells(pieces, run, cells, targetSpawnCount, spawned, seed) {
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
    const type = chooseEnemyType(run, nextSeed, nextSpawned);
    const candidatePieces = [
      ...nextPieces,
      createPiece(`w${run.wave}-e${run.enemiesSpawned + nextSpawned + 1}`, PLAYERS.enemy, cell.row, cell.col, false, type),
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
  // Preserve authored pattern order.
  // Do not append all playable cells here, because that turns formations
  // back into unpredictable scatter.
  return pattern.cells
    .filter(([cellRow, col]) => cellRow === row && col >= 0 && col < BOARD_SIZE)
    .map(([cellRow, col], index) => ({ row: cellRow, col, patternOrder: index }));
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

function isBoardDense(pieces) {
  return pieces.length >= Math.floor((BOARD_SIZE * BOARD_SIZE) / 2) - 3;
}

function dangerLineCrowded(pieces) {
  return pieces.filter((piece) => piece.owner === PLAYERS.enemy && piece.row >= BOARD_SIZE - 2).length >= 2;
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

function chooseEnemyType(run, seed, index) {
  if (run.wave < 2 || index === 0) return 'soldier';
  if ((seed + run.wave + index) % 5 !== 0) return 'soldier';
  return SPECIAL_TYPES[(seed + run.pressure + index) % SPECIAL_TYPES.length];
}

function ensureEnemyCommander(pieces, run) {
  const enemyPieces = pieces.filter((piece) => piece.owner === PLAYERS.enemy);
  const hasEnemyKing = enemyPieces.some((piece) => piece.king);

  if (hasEnemyKing || enemyPieces.length === 0) return pieces;

  const bestCommander = [...enemyPieces].sort((a, b) => {
    const rowScore = a.row - b.row;
    if (rowScore !== 0) return rowScore;
    return Math.abs(2.5 - a.col) - Math.abs(2.5 - b.col);
  })[0];

  return pieces.map((piece) =>
    piece.id === bestCommander.id
      ? { ...piece, king: true, promotedByVacuum: true }
      : piece
  );
}

export function advanceEnemySoldiersAfterPlayerTurn(state) {
  let pieces = state.pieces.map((piece) => ({ ...piece }));

  const soldiers = pieces
    .filter((piece) => piece.owner === PLAYERS.enemy && !piece.king)
    .sort((a, b) => b.row - a.row);

  for (const soldier of soldiers) {
    if (soldier.row >= BOARD_SIZE - 1) {
      soldier.king = true;
      soldier.promotedByPressure = true;
      continue;
    }

    const targetRow = soldier.row + 1;
    const occupied = pieces.some(
      (piece) => piece.id !== soldier.id && piece.row === targetRow && piece.col === soldier.col,
    );

    if (!occupied) {
      soldier.row = targetRow;
    }

    if (soldier.row >= BOARD_SIZE - 1) {
      soldier.king = true;
      soldier.promotedByPressure = true;
    }
  }

  return {
    ...state,
    pieces,
    message: `${state.message} Enemy soldiers advance.`,
  };
}