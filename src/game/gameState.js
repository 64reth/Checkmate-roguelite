import { createStartingPieces, getPieceById, getStartingFormation } from './board.js';
import { PHASES, PLAYERS } from './constants.js';
import { createInitialArmy, deployReservePiece, getDeployableCells as getArmyDeployableCells, hydrateArmy, canSelectReserve } from './army.js';
import { createComboState, getComboScore, registerCapture, resetCombo } from './comboSystem.js';
import { chooseEnemyMove } from './ai.js';
import { applyMove, getCapturesForPiece, getLegalMovesForOwner } from './rules.js';
import { getCaptureRoutes } from './chainResolver.js';
import {
  applyAfterCapturePerks,
  applyEncounterSetup,
  createPerkChoices,
  createRunState,
  getCaptureScore,
  getComboStartBonus,
  getRuleModifiers,
  getSpecialCaptureBonus,
} from './perks.js';
import {
  advanceEnemySoldiersAfterPlayerTurn,
  queueComboReinforcements,
  rescuePlayerLock,
  shouldSpawnWave,
  spawnPressureWave,
} from './spawning.js';
import {
  applyBacklineRelic,
  applyDeploymentRelics,
  closeShop,
  getCaptureCoinReward,
  getChainCoinBonus,
  getSurvivalCoinBonus,
  openShop,
  purchaseShopItem,
  shouldOpenShop,
} from './shop.js';



export function createInitialGameState(seed = 17) {
  const run = createRunState(normalizeSeed(seed));
  const formation = getStartingFormation(run.spawnSeed);

  return evaluateState({
    pieces: applyEncounterSetup(createStartingPieces(run.spawnSeed), run),
    turn: PLAYERS.player,
    selectedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    forcedPieceId: null,
    combo: createComboState(),
    score: 0,
    turnsLeft: 0,
    phase: PHASES.playing,
    message: 'Engineer a chain. Captures are mandatory.',
    eventId: 0,
    lastMove: null,
    run: { ...run, formationName: formation.name },
    army: createInitialArmy(),
  });
}

function normalizeSeed(seed) {
  const value = Number(seed);
  if (!Number.isFinite(value)) return 17;
  return Math.max(1, Math.floor(value) % 9973);
}

export function selectPiece(state, pieceId) {
  if (state.chainQueue || state.enemyQueue || state.phase !== PHASES.playing || state.turn !== PLAYERS.player) return state;

  const piece = getPieceById(state.pieces, pieceId);
  if (!piece || piece.owner !== PLAYERS.player) return state;
  if (state.forcedPieceId && state.forcedPieceId !== pieceId) return state;

  const legalMoves = getLegalMovesForOwner(state.pieces, PLAYERS.player, state.forcedPieceId, getRuleModifiers(state));
  const canMove = legalMoves.some((move) => move.pieceId === pieceId);
  if (!canMove) return state;

  const routes = getCaptureRoutes(state, pieceId);
  if (routes.length === 1) return executeCaptureRoute(state, routes[0]);

  return {
    ...state,
    selectedPieceId: pieceId,
    chainRoutes: routes,
    army: { ...state.army, selectedReserveId: null },
  };
}

export function selectReservePiece(state, reserveId) {
  if (state.chainQueue || state.enemyQueue) return state;
  if (!canSelectReserve(state, reserveId)) return state;
  return {
    ...state,
    selectedPieceId: null,
    chainRoutes: [],
    army: {
      ...state.army,
      selectedReserveId: state.army.selectedReserveId === reserveId ? null : reserveId,
    },
  };
}

export function getDeployableCells(state) {
  if (state.chainQueue || state.enemyQueue) return [];
  if (!state.army?.selectedReserveId) return [];
  return getArmyDeployableCells(state);
}

export function getSelectedRoutes(state) {
  return state.chainRoutes ?? [];
}

export function getSelectablePieceIds(state) {
  if (state.chainQueue || state.enemyQueue) return [];
  if (state.phase !== PHASES.playing || state.turn !== PLAYERS.player) return [];

  return [
    ...new Set(
      getLegalMovesForOwner(state.pieces, PLAYERS.player, state.forcedPieceId, getRuleModifiers(state)).map((move) => move.pieceId),
    ),
  ];
}

export function getSelectedMoves(state) {
  if (state.chainQueue || state.enemyQueue) return [];
  if (!state.selectedPieceId) return [];
  if (state.chainRoutes?.length > 0) {
    return state.chainRoutes.map((route) => ({
      type: 'route',
      pieceId: state.selectedPieceId,
      to: route.landing,
      routeId: route.id,
    }));
  }

  return getLegalMovesForOwner(state.pieces, PLAYERS.player, state.forcedPieceId, getRuleModifiers(state)).filter(
    (move) => move.pieceId === state.selectedPieceId,
  );
}

export function playPlayerMove(state, row, col) {
  if (state.chainQueue || state.enemyQueue) return state;
  if (state.phase !== PHASES.playing || state.turn !== PLAYERS.player) return state;

  if (state.army?.selectedReserveId) {
    return evaluateState(applyDeploymentRelics(deployReservePiece(state, row, col)));
  }

  if (!state.selectedPieceId) return state;

  if (state.chainRoutes?.length > 0) {
    const route = state.chainRoutes.find((candidate) => candidate.landing.row === row && candidate.landing.col === col);
    return route ? executeCaptureRoute(state, route) : state;
  }

  const move = getSelectedMoves(state).find((candidate) => candidate.to.row === row && candidate.to.col === col);
  if (!move) return state;

  const capturedPiece = move.capturedPieceId ? getPieceById(state.pieces, move.capturedPieceId) : null;
  const moved = applyMove(state.pieces, move, getRuleModifiers(state));
  const didCapture = move.type === 'capture';
  const comboGain = didCapture ? 1 + getComboStartBonus(state) + getSpecialCaptureBonus(capturedPiece) : 0;
  const combo = didCapture ? registerCapture(state.combo, PLAYERS.player, comboGain) : resetCombo(state.combo);
  const captureScore = didCapture ? getCaptureScore(getComboScore(combo.current), state, move, combo.current) : 0;
  const captureCoins = didCapture ? getCaptureCoinReward(state, move, combo.current) : 0;
  let next = {
    ...state,
    pieces: moved.pieces,
    combo,
    score: state.score + captureScore,
    run: didCapture
      ? {
          ...state.run,
          coins: (state.run.coins ?? 0) + captureCoins,
          firstCaptureTaken: true,
          recentChain: Math.max(state.run.recentChain ?? 0, combo.current),
        }
      : { ...state.run, momentum: Math.max(0, state.run.momentum - 1) },
    messageAddOn: '',
  };

  if (didCapture) {
    next = applyAfterCapturePerks(next, move, combo.current, capturedPiece);
  }

  const movedPiece = getPieceById(next.pieces, move.pieceId);
  const followUpCaptures = didCapture && movedPiece ? getCapturesForPiece(next.pieces, movedPiece, getRuleModifiers(next)) : [];
  const chainContinues = followUpCaptures.length > 0;

const resolvedPlayerMove = {
  ...next,
  selectedPieceId: chainContinues ? move.pieceId : null,
  forcedPieceId: chainContinues ? move.pieceId : null,
  chainRoutes: [],
  turn: chainContinues ? PLAYERS.player : PLAYERS.enemy,
  message: `${getMoveMessage(move, combo.current, moved.promoted, chainContinues)}${next.messageAddOn}`,
  eventId: state.eventId + 1,
  lastMove: { ...move, owner: PLAYERS.player, comboLevel: combo.current },
};

return evaluateState(
  chainContinues
    ? resolvedPlayerMove
    : advanceEnemySoldiersAfterPlayerTurn(resolvedPlayerMove),
);
}

export function advanceChainQueue(state) {
  if (!state.chainQueue || state.phase !== PHASES.playing) return state;

  const [move, ...remainingMoves] = state.chainQueue.moves;
  if (!move) return finishChainQueue(state);

  const capturedPiece = move.capturedPieceId ? getPieceById(state.pieces, move.capturedPieceId) : null;
  const moved = applyMove(state.pieces, move, getRuleModifiers(state));
  const comboGain = 1 + getComboStartBonus(state) + getSpecialCaptureBonus(capturedPiece);
  const combo = registerCapture(state.combo, PLAYERS.player, comboGain);
  const captureScore = getCaptureScore(getComboScore(combo.current), state, move, combo.current);
  const captureCoins = getCaptureCoinReward(state, move, combo.current);
  let next = {
    ...state,
    pieces: moved.pieces,
    combo,
    score: state.score + captureScore,
    run: {
      ...state.run,
      coins: (state.run.coins ?? 0) + captureCoins,
      firstCaptureTaken: true,
      recentChain: Math.max(state.run.recentChain ?? 0, combo.current),
    },
    lastMove: { ...move, owner: PLAYERS.player, comboLevel: combo.current },
    eventId: state.eventId + 1,
    messageAddOn: '',
  };

  next = applyAfterCapturePerks(next, move, combo.current, capturedPiece);

  const completed = state.chainQueue.completed + 1;
  const total = state.chainQueue.total;
  const promoted = state.chainQueue.promoted || moved.promoted;

  const steppedState = {
    ...next,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue:
      remainingMoves.length > 0
        ? {
            ...state.chainQueue,
            moves: remainingMoves,
            completed,
            promoted,
          }
        : null,
    turn: remainingMoves.length > 0 ? PLAYERS.player : PLAYERS.enemy,
    message:
      remainingMoves.length > 0
        ? `Chain jump ${completed}/${total}. Combo at ${combo.current}x.${next.messageAddOn}`
        : `${getMoveMessage(move, combo.current, promoted, false)} Route fired: ${total} jumps, +${state.chainQueue.estimatedScore}.${next.messageAddOn}`,
  };

  if (remainingMoves.length > 0) return steppedState;

  const chainCoins = getChainCoinBonus(steppedState, total);
  const paidState = {
    ...steppedState,
    run: { ...steppedState.run, coins: (steppedState.run.coins ?? 0) + chainCoins },
    message: chainCoins > 0 ? `${steppedState.message} +${chainCoins} chain coins.` : steppedState.message,
  };

  return evaluateState(
  advanceEnemySoldiersAfterPlayerTurn(
    queueComboReinforcements(paidState, total),
  ),
);
}

export function playEnemyTurn(state) {
  if (state.enemyQueue || state.phase !== PHASES.playing || state.turn !== PLAYERS.enemy) return state;

  const queue = buildEnemyQueue(state);
  if (queue.moves.length === 0) return finishEnemyTurn(state, 0);

  return {
    ...state,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    enemyQueue: queue,
    message: queue.total > 1 ? 'Enemy chain incoming.' : 'Enemy advances.',
    eventId: state.eventId + 1,
  };
}

export function advanceEnemyQueue(state) {
  if (!state.enemyQueue || state.phase !== PHASES.playing) return state;

  const [move, ...remainingMoves] = state.enemyQueue.moves;
  if (!move) return finishEnemyTurn(state, state.enemyQueue.captures);

  const capturedPiece = move.capturedPieceId ? getPieceById(state.pieces, move.capturedPieceId) : null;
  const moved = applyMove(state.pieces, move);
  const captures = state.enemyQueue.captures + (move.type === 'capture' ? 1 : 0);
  let next = {
    ...state,
    pieces: moved.pieces,
    lastMove: { ...move, owner: PLAYERS.enemy, comboLevel: captures },
    enemyQueue:
      remainingMoves.length > 0
        ? {
            ...state.enemyQueue,
            moves: remainingMoves,
            captures,
            completed: state.enemyQueue.completed + 1,
          }
        : null,
    run: state.enemyQueue.seed !== undefined ? { ...state.run, spawnSeed: state.enemyQueue.seed } : state.run,
    eventId: state.eventId + 1,
    message:
      remainingMoves.length > 0
        ? `Enemy jump ${state.enemyQueue.completed + 1}/${state.enemyQueue.total}.`
        : move.type === 'capture'
          ? 'Enemy hit lands. Your turn.'
          : 'Enemy line advances. Your turn.',
  };

  if (move.type === 'capture') {
    next = applyBacklineRelic(next, capturedPiece);
  }

  return remainingMoves.length > 0 ? next : finishEnemyTurn(next, captures);
}

function finishEnemyTurn(state, captures) {
  const next = {
    ...state,
    enemyQueue: null,
    combo: resetCombo(state.combo),
    turn: PLAYERS.player,
    turnsLeft: state.turnsLeft + 1,
    run: {
      ...state.run,
      momentum: Math.max(0, state.run.momentum - 1),
      pressure: Math.min(12, state.run.pressure + (captures > 0 ? 1 : 0)),
      recentChain: Math.max(0, (state.run.recentChain ?? 0) - 1),
      reinforcementDelay: Math.max(0, (state.run.reinforcementDelay ?? 0) - 1),
      claimedTurnRefund: false,
      firstCaptureTaken: false,
    },
    message: captures > 1 ? `Enemy chained ${captures} captures. Set up the counterplay.` : state.message,
  };

  return evaluateState(next);
}

export function choosePerk(state, perkId) {
  if (state.phase !== PHASES.reward || !state.run.perkChoices.includes(perkId)) return state;

  const run = {
    ...state.run,
    encounter: state.run.encounter + 1,
    perks: [...state.run.perks, perkId],
    perkChoices: [],
    lastRewardWave: state.run.wavesCleared,
    claimedTurnRefund: false,
    firstCaptureTaken: false,
  };

  return evaluateState(spawnPressureWave({
    ...state,
    pieces: applyEncounterSetup(state.pieces, run),
    army: { ...hydrateArmy(state.army), selectedReserveId: null },
    turn: PLAYERS.player,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    combo: resetCombo(state.combo),
    phase: PHASES.playing,
    message: `Perk installed. Wave ${run.wave}: survive the surge.`,
    messageAddOn: '',
    eventId: state.eventId + 1,
    lastMove: null,
    run,
  }));
}

export function buyShopItem(state, itemId) {
  return purchaseShopItem(state, itemId);
}

export function continueFromShop(state) {
  if (state.phase !== PHASES.shop) return state;

  const nextWave = (state.run.wave ?? 1) + 1;

  return evaluateState(spawnPressureWave({
    ...closeShop(state),
    phase: PHASES.playing,
    turn: PLAYERS.player,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    combo: resetCombo(state.combo),
    run: {
      ...state.run,
      wave: nextWave,
      shopOffers: [],
      firstDeploymentThisWave: false,
      backlineSavedThisWave: false,
      recentChain: 0,
      pressure: Math.min(12, (state.run.pressure ?? 1) + 1),
    },
    message: `Wave ${nextWave} begins. The frontline advances.`,
    messageAddOn: '',
    eventId: state.eventId + 1,
  }));
}

function getMoveMessage(move, comboLevel, promoted, chainContinues) {
  if (chainContinues && comboLevel >= 3) return 'Triple jump online. Keep firing.';
  if (chainContinues) return 'Chain window open. Take another jump.';
  if (promoted) return 'Crowned. Kings crack the board wide open.';
  if (move.type === 'capture' && comboLevel >= 3) return 'Huge chain. That is the run.';
  if (move.type === 'capture') return 'Clean hit. Look for the next setup.';
  return 'Positioned. The enemy will bite if you bait them.';
}

function evaluateState(state) {
  state = { ...state, army: hydrateArmy(state.army) };
  if (state.phase === PHASES.shop) return state;
  const playerPieces = state.pieces.filter((piece) => piece.owner === PLAYERS.player);
  const enemyPieces = state.pieces.filter((piece) => piece.owner === PLAYERS.enemy);

  if (enemyPieces.length === 0) {
    const wavesCleared = state.run.awaitingReinforcementWave ? state.run.wavesCleared : state.run.wavesCleared + 1;
    const survivalCoins = getSurvivalCoinBonus();
    const nextRun = {
      ...state.run,
      wavesCleared,
      awaitingReinforcementWave: false,
      coins: (state.run.coins ?? 0) + survivalCoins,
      firstDeploymentThisWave: false,
      backlineSavedThisWave: false,
    };

    return openShop({
      ...state,
      selectedPieceId: null,
      forcedPieceId: null,
      chainRoutes: [],
      chainQueue: null,
      enemyQueue: null,
      turn: PLAYERS.player,
      run: nextRun,
      message: `Wave ${state.run.wave} cleared. +${survivalCoins} survival coins. Visit the shop before the next wave.`,
      messageAddOn: '',
    });
  }

  if (playerPieces.length === 0) {
    return { ...state, phase: PHASES.lost, message: 'All pieces lost. The chain broke.' };
  }

  const pressuredState =
    !state.forcedPieceId && state.turnsLeft > 0 && shouldSpawnWave(state) ? spawnPressureWave({ ...state, messageAddOn: '' }) : state;

  const legalMoves = getLegalMovesForOwner(
    pressuredState.pieces,
    pressuredState.turn,
    pressuredState.forcedPieceId,
    pressuredState.turn === PLAYERS.player ? getRuleModifiers(pressuredState) : {},
  );

  if (legalMoves.length === 0) {
    const rescuedState = pressuredState.turn === PLAYERS.player ? rescuePlayerLock(pressuredState) : pressuredState;
    const rescuedMoves = getLegalMovesForOwner(
      rescuedState.pieces,
      rescuedState.turn,
      rescuedState.forcedPieceId,
      rescuedState.turn === PLAYERS.player ? getRuleModifiers(rescuedState) : {},
    );

    if (rescuedMoves.length > 0) return rescuedState;

    return {
      ...pressuredState,
      phase: pressuredState.turn === PLAYERS.player ? PHASES.lost : PHASES.playing,
      turn: PLAYERS.player,
      run: pressuredState.run,
      message: pressuredState.turn === PLAYERS.player ? 'No legal moves. The pressure locks the board.' : 'Enemy stalled. The swarm hesitates.',
    };
  }

  return pressuredState;
}

function executeCaptureRoute(state, route) {
  return {
    ...state,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue: {
      moves: route.moves,
      total: route.moves.length,
      completed: 0,
      estimatedScore: route.estimatedScore,
      estimatedMomentum: route.estimatedMomentum,
      promoted: false,
    },
    enemyQueue: null,
    message: route.moves.length >= 3 ? 'Route locked. Jackpot chain firing.' : 'Route locked. Chain firing.',
    eventId: state.eventId + 1,
  };
}

function buildEnemyQueue(state) {
  let pieces = state.pieces;
  let run = state.run;
  let forcedPieceId = null;
  const moves = [];
  let seed = run.spawnSeed;

  while (moves.length < 6) {
    const decision = chooseEnemyMove(pieces, forcedPieceId, run);
    const move = decision.move;
    if (!move) break;

    moves.push(move);
    seed = decision.seed ?? seed;

    const moved = applyMove(pieces, move);
    pieces = moved.pieces;
    run = { ...run, spawnSeed: seed };

    if (move.type !== 'capture' || moved.followUpCaptures.length === 0) break;
    forcedPieceId = move.pieceId;
  }

  return {
    moves,
    total: moves.length,
    completed: 0,
    captures: 0,
    seed,
  };
}

function finishChainQueue(state) {
  return evaluateState({
    ...state,
    chainQueue: null,
    turn: PLAYERS.enemy,
  });
}
