import { getActiveNodeModifiers, getModifierFormationBonus } from './nodeModifiers.js';
import { createStartingPieces, getPieceById, getStartingFormation } from './board.js';
import { PHASES, PLAYERS } from './constants.js';
import { createInitialArmy, deployReservePiece, getDeployableCells as getArmyDeployableCells, hydrateArmy, canSelectReserve } from './army.js';
import { createComboState, getComboScore, markStreakGain, reduceCombo, registerCapture, resetCombo } from './comboSystem.js';
import { chooseEnemyMove, recordEnemyMoveMemory } from './ai.js';
import { tickBombersAfterPlayerTurn, triggerCapturedBomber } from './bombers.js';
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
  getFormationsForWave,
  hasWaveFormationsRemaining,
  isFormationBroken,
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
  getCaptureStreakBonus,
  getChainCoinBonus,
  getSurvivalCoinBonus,
  openShop,
  purchaseShopItem,
} from './shop.js';
import {
  addScoreToRound,
  applyCaptureMoveRefunds,
  completeCurrentNode,
  getCurrentNode,
  getNextNode,
  getRoundClearCoinBonus,
  getRoundClearMessage,
  isCombatNode,
  isRoundClear,
  markNonCaptureAction,
  prepareCombatRoundRun,
  resetMoveRefunds,
  spendPlayerMove,
} from './progression.js';



export function createInitialGameState(seed = 17) {
  const run = createRunState(normalizeSeed(seed));
const roundRun = prepareCombatRoundRun(run, getCurrentNode(run));
const formation = getStartingFormation(roundRun.spawnSeed);
const formationsThisWave = Math.max(
  1,
  getFormationsForWave(roundRun.wave) + getModifierFormationBonus(getActiveNodeModifiers(roundRun)),
);
const activeFormationId = `w${roundRun.wave}-f1`;

  return evaluateState({
    pieces: applyEncounterSetup(tagFormation(createStartingPieces(run.spawnSeed), activeFormationId), roundRun),
    turn: PLAYERS.player,
    selectedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    forcedPieceId: null,
    combo: createComboState(),
    voidCells: [],
    score: 0,
    turnsLeft: 0,
    phase: PHASES.playing,
    message: 'Engineer a chain. Captures are mandatory.',
    eventId: 0,
    lastMove: null,
    run: { ...roundRun, formationsThisWave, formationsSpawned: 1, activeFormationId, formationKills: 0, formationName: formation.name },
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
    const keepsStreak = state.run.relics?.includes('chain-relay') && state.run.lastActionCapture;
    const attemptedDeployment = deployReservePiece(
      {
        ...state,
        combo: keepsStreak ? state.combo : resetCombo(state.combo),
        run: keepsStreak ? { ...state.run, chainRelayPrimed: true } : markNonCaptureAction(state.run),
      },
      row,
      col,
    );
    if (!attemptedDeployment.lastDeployedPieceId) return state;

    const deployed = applyDeploymentRelics(spendPlayerMove(attemptedDeployment));
    return evaluateState(tickBombersAfterPlayerTurn(deployed));
  }

  if (!state.selectedPieceId) return state;

  if (state.chainRoutes?.length > 0) {
    const route = state.chainRoutes.find((candidate) => candidate.landing.row === row && candidate.landing.col === col);
    return route ? executeCaptureRoute(state, route) : state;
  }

  const move = getSelectedMoves(state).find((candidate) => candidate.to.row === row && candidate.to.col === col);
  if (!move) return state;

  state = spendPlayerMove(state);
  const capturedPiece = move.capturedPieceId ? getPieceById(state.pieces, move.capturedPieceId) : null;
  const moved = applyMove(state.pieces, move, getRuleModifiers(state));
  const didCapture = move.type === 'capture';
  const movingPiece = getPieceById(state.pieces, move.pieceId);
  const comboGain = didCapture ? 1 + getComboStartBonus(state) + getSpecialCaptureBonus(capturedPiece) + getCaptureStreakBonus(state, move) : 0;
  const combo = didCapture ? registerCapture(state.combo, PLAYERS.player, comboGain) : resetCombo(state.combo);
  const captureScore = didCapture ? getCaptureScore(getComboScore(combo.current), state, move, combo.current) : 0;
  const captureCoins = didCapture ? getCaptureCoinReward(state, move, combo.current) : 0;
  let next = addScoreToRound({
    ...state,
    pieces: moved.pieces,
    combo,
    run: didCapture
      ? {
          ...state.run,
          coins: (state.run.coins ?? 0) + captureCoins,
          verticalDoctrineClaimed:
            state.run.verticalDoctrineClaimed ||
            (state.run.relics?.includes('vertical-doctrine') && move.captureDirection?.[1] === 0),
          deploymentsUsed:
            capturedPiece?.owner === PLAYERS.enemy && capturedPiece.king && state.run.relics?.includes('crownbreaker')
              ? Math.max(0, (state.run.deploymentsUsed ?? 0) - 1)
              : state.run.deploymentsUsed ?? 0,
          formationKills:
            capturedPiece?.formationId === state.run.activeFormationId ? (state.run.formationKills ?? 0) + 1 : state.run.formationKills ?? 0,
          firstCaptureTaken: true,
          lastActionCapture: true,
          chainRelayPrimed: movingPiece?.fresh ? false : state.run.chainRelayPrimed,
          recentChain: Math.max(state.run.recentChain ?? 0, combo.current),
        }
      : { ...markNonCaptureAction(state.run), momentum: Math.max(0, state.run.momentum - 1) },
    messageAddOn: '',
  }, captureScore);

  if (didCapture) {
    next = applyAfterCapturePerks(next, move, combo.current, capturedPiece);
    next = triggerCapturedBomber(next, capturedPiece);
  }

  const movedPiece = getPieceById(next.pieces, move.pieceId);
  if (didCapture && movingPiece?.fresh) {
    next = addScoreToRound({
      ...next,
      pieces: next.pieces.map((piece) => (piece.id === move.pieceId ? { ...piece, fresh: false } : piece)),
      messageAddOn: `${next.messageAddOn} Fresh bonus fires.`,
    }, 75);
  }
  if (didCapture) {
    next = applyCaptureMoveRefunds(next, 1, next.combo.current);
  }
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

  return evaluateState(chainContinues ? resolvedPlayerMove : tickBombersAfterPlayerTurn(advanceEnemySoldiersAfterPlayerTurn(resolvedPlayerMove)));
}

export function advanceChainQueue(state) {
  if (!state.chainQueue || state.phase !== PHASES.playing) return state;

  const [move, ...remainingMoves] = state.chainQueue.moves;
  if (!move) return finishChainQueue(state);

  const capturedPiece = move.capturedPieceId ? getPieceById(state.pieces, move.capturedPieceId) : null;
  const movingPiece = getPieceById(state.pieces, move.pieceId);
  const moved = applyMove(state.pieces, move, getRuleModifiers(state));
  const comboGain = 1 + getComboStartBonus(state) + getSpecialCaptureBonus(capturedPiece) + getCaptureStreakBonus(state, move);
  const combo = registerCapture(state.combo, PLAYERS.player, comboGain);
  const captureScore = getCaptureScore(getComboScore(combo.current), state, move, combo.current);
  const captureCoins = getCaptureCoinReward(state, move, combo.current);
  let next = addScoreToRound({
    ...state,
    pieces: moved.pieces,
    combo,
    run: {
      ...state.run,
      coins: (state.run.coins ?? 0) + captureCoins,
      verticalDoctrineClaimed:
        state.run.verticalDoctrineClaimed || (state.run.relics?.includes('vertical-doctrine') && move.captureDirection?.[1] === 0),
      deploymentsUsed:
        capturedPiece?.owner === PLAYERS.enemy && capturedPiece.king && state.run.relics?.includes('crownbreaker')
          ? Math.max(0, (state.run.deploymentsUsed ?? 0) - 1)
          : state.run.deploymentsUsed ?? 0,
      formationKills:
        capturedPiece?.formationId === state.run.activeFormationId ? (state.run.formationKills ?? 0) + 1 : state.run.formationKills ?? 0,
      firstCaptureTaken: true,
      lastActionCapture: true,
      chainRelayPrimed: movingPiece?.fresh ? false : state.run.chainRelayPrimed,
      recentChain: Math.max(state.run.recentChain ?? 0, combo.current),
    },
    lastMove: { ...move, owner: PLAYERS.player, comboLevel: combo.current },
    eventId: state.eventId + 1,
    messageAddOn: '',
  }, captureScore);

  next = applyAfterCapturePerks(next, move, combo.current, capturedPiece);
  next = triggerCapturedBomber(next, capturedPiece);
  if (movingPiece?.fresh) {
    next = addScoreToRound({
      ...next,
      pieces: next.pieces.map((piece) => (piece.id === move.pieceId ? { ...piece, fresh: false } : piece)),
      messageAddOn: `${next.messageAddOn} Fresh bonus fires.`,
    }, 75);
  }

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
        ? `Chain jump ${completed}/${total}. Streak at ${combo.current}x.${next.messageAddOn}`
        : `${getMoveMessage(move, combo.current, promoted, false)} Route fired: ${total} jumps, +${state.chainQueue.estimatedScore}.${next.messageAddOn}`,
  };

  if (remainingMoves.length > 0) return steppedState;

  const chainCoins = getChainCoinBonus(steppedState, total, steppedState.combo.current);
  const paidState = {
    ...steppedState,
    combo: markStreakGain(steppedState.combo, total),
    run: { ...steppedState.run, coins: (steppedState.run.coins ?? 0) + chainCoins },
    message: chainCoins > 0 ? `${steppedState.message} +${chainCoins} chain coins.` : steppedState.message,
  };

  const refundedState = applyCaptureMoveRefunds(paidState, total, paidState.combo.current);
  return evaluateState(tickBombersAfterPlayerTurn(advanceEnemySoldiersAfterPlayerTurn(queueComboReinforcements(refundedState, total))));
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
  const shieldBlocked = Boolean(moved.shieldBlocked);
  const captures = state.enemyQueue.captures + (move.type === 'capture' && !shieldBlocked ? 1 : 0);
  let next = {
    ...state,
    pieces: moved.pieces,
    voidCells: [],
    lastMove: { ...move, owner: PLAYERS.enemy, comboLevel: captures, shieldBlocked },
    enemyQueue:
      remainingMoves.length > 0
        ? {
            ...state.enemyQueue,
            moves: remainingMoves,
            captures,
            completed: state.enemyQueue.completed + 1,
          }
        : null,
    run: {
      ...(state.enemyQueue.seed !== undefined ? { ...state.run, spawnSeed: state.enemyQueue.seed } : state.run),
      kingMoveMemory: recordEnemyMoveMemory(state.run, move),
    },
    eventId: state.eventId + 1,
    message:
      remainingMoves.length > 0
        ? shieldBlocked
          ? `Enemy jump ${state.enemyQueue.completed + 1}/${state.enemyQueue.total}. Shield blocks the hit.`
          : `Enemy jump ${state.enemyQueue.completed + 1}/${state.enemyQueue.total}.`
        : shieldBlocked
          ? 'Shield blocks the capture. Your turn.'
          : move.type === 'capture'
          ? 'Enemy hit lands. Your turn.'
          : 'Enemy line advances. Your turn.',
  };

  if (move.type === 'capture' && !shieldBlocked) {
    next = applyBacklineRelic(next, capturedPiece);
  }

  return remainingMoves.length > 0 ? next : finishEnemyTurn(next, captures);
}

function finishEnemyTurn(state, captures) {
  const next = {
    ...state,
    enemyQueue: null,
    combo: captures > 0 ? reduceCombo(state.combo, captures * 2) : state.combo,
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

export function continueFromRoundClear(state) {
  if (state.phase !== PHASES.roundClear) return state;

  const advancedRun = completeCurrentNode(state.run);
  const nextNode = getCurrentNode(advancedRun);

  if (!nextNode) {
    return {
      ...state,
      phase: PHASES.won,
      message: 'Track complete. The run cashes out in style.',
    };
  }

  if (nextNode.type === 'shop') {
    return openShop({
      ...state,
      phase: PHASES.shop,
      run: advancedRun,
      selectedPieceId: null,
      forcedPieceId: null,
      chainRoutes: [],
      chainQueue: null,
      enemyQueue: null,
      turn: PLAYERS.player,
      message: 'Shop node reached. Spend carefully before the next quota.',
    });
  }

  if (nextNode.type === 'cache') {
    return continueFromRoundClear({
      ...state,
      phase: PHASES.roundClear,
      run: {
        ...advancedRun,
        coins: (advancedRun.coins ?? 0) + 8,
      },
      message: 'Cache node collected. +8 coins.',
    });
  }

  if (isCombatNode(nextNode)) {
    return startCombatNode(state, advancedRun, nextNode);
  }

  return { ...state, phase: PHASES.won, run: advancedRun, message: 'Track complete.' };
}

export function continueFromShop(state) {
  if (state.phase !== PHASES.shop) return state;

  const advancedRun = completeCurrentNode(state.run);
  const nextNode = getCurrentNode(advancedRun);

  if (!nextNode) return { ...closeShop(state), phase: PHASES.won, run: advancedRun, message: 'Track complete.' };
  if (isCombatNode(nextNode)) return startCombatNode(closeShop(state), advancedRun, nextNode);
  if (nextNode.type === 'shop') return openShop({ ...state, run: advancedRun, message: 'Another shop node opens.' });
  return { ...closeShop(state), phase: PHASES.won, run: advancedRun, message: 'Track complete.' };
}

function clearRound(state) {
  const coinBonus = getRoundClearCoinBonus(state.run);
  const run = {
    ...state.run,
    coins: (state.run.coins ?? 0) + coinBonus,
    wavesCleared: (state.run.wavesCleared ?? 0) + 1,
    shopOffers: [],
  };

  return {
    ...state,
    phase: PHASES.roundClear,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    turn: PLAYERS.player,
    run,
    message: getRoundClearMessage(run, coinBonus),
    messageAddOn: '',
  };
}

function startCombatNode(state, run, node) {
  const nextRound = (run.round ?? 1) + 1;
  const combatRun = prepareCombatRoundRun(
    {
      ...run,
      round: nextRound,
      wave: nextRound,
      pressure: Math.min(12, (run.pressure ?? 1) + (node.type === 'boss' ? 2 : node.type === 'elite' ? 1 : 0)),
      spawnSeed: normalizeSeed((run.spawnSeed ?? 17) + 137),
    },
    node,
  );
  const formationsThisWave = Math.max(1, getFormationsForWave(combatRun.wave) + getModifierFormationBonus(getActiveNodeModifiers(combatRun)));
  const activeFormationId = `w${combatRun.wave}-f1`;
  const formation = getStartingFormation(combatRun.spawnSeed);

  return evaluateState({
    ...state,
    pieces: applyEncounterSetup(tagFormation(createStartingPieces(combatRun.spawnSeed), activeFormationId), combatRun),
    phase: PHASES.playing,
    turn: PLAYERS.player,
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    combo: resetCombo(state.combo),
    voidCells: [],
    turnsLeft: 0,
    run: {
      ...combatRun,
      formationsThisWave,
      formationsSpawned: 1,
      activeFormationId,
      formationKills: 0,
      formationName: formation.name,
    },
    army: { ...hydrateArmy(state.army), selectedReserveId: null },
    message: `${node.label} ${nextRound} begins. Hit ${combatRun.roundQuota} before moves run out.`,
    messageAddOn: '',
    eventId: state.eventId + 1,
    lastMove: null,
  });
}

function getMoveMessage(move, comboLevel, promoted, chainContinues) {
  if (chainContinues && comboLevel >= 3) return 'Triple jump online. Streak keeps firing.';
  if (chainContinues) return 'Chain window open. Extend the streak.';
  if (promoted) return 'Crowned. Kings crack the board wide open.';
  if (move.type === 'capture' && comboLevel >= 6) return 'Streak is printing money. Keep the captures coming.';
  if (move.type === 'capture' && comboLevel >= 3) return 'Huge streak. That is the run.';
  if (move.type === 'capture') return 'Clean hit. Capture again to keep the streak alive.';
  return 'Positioned. Streak broken, but the bait is set.';
}

function evaluateState(state) {
  state = { ...state, army: hydrateArmy(state.army), voidCells: [] };
  if (state.phase === PHASES.shop || state.phase === PHASES.roundClear) return state;
  const playerPieces = state.pieces.filter((piece) => piece.owner === PLAYERS.player);

  if (playerPieces.length === 0) {
    return { ...state, phase: PHASES.lost, message: 'All pieces lost. The chain broke.' };
  }

  if (isRoundClear(state)) {
    return clearRound(state);
  }

  if (!state.chainQueue && !state.enemyQueue && (state.run.movesLeft ?? 0) <= 0) {
    return {
      ...state,
      phase: PHASES.lost,
      turn: PLAYERS.player,
      message: `Moves exhausted at ${state.run.roundScore ?? 0}/${state.run.roundQuota ?? 0}. The quota holds.`,
    };
  }

  if (isFormationBroken(state)) {
    const clearedState = {
      ...state,
      run: {
        ...state.run,
        activeFormationId: null,
        formationKills: 0,
      },
      message: `${state.message} Formation broken.`,
    };

    if (hasWaveFormationsRemaining(clearedState.run)) {
      return evaluateState(spawnPressureWave(clearedState));
    }

    return evaluateState(spawnPressureWave({
      ...clearedState,
      run: {
        ...clearedState.run,
        wave: (clearedState.run.wave ?? 1) + 1,
        formationsThisWave: getFormationsForWave((clearedState.run.wave ?? 1) + 1),
        formationsSpawned: 0,
      },
      message: `${clearedState.message} Next formation cycle begins.`,
    }));
  }

  if (!state.run.activeFormationId && hasWaveFormationsRemaining(state.run)) {
    return evaluateState(spawnPressureWave(state));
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
    ...spendPlayerMove(state),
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
    run = { ...run, spawnSeed: seed, kingMoveMemory: recordEnemyMoveMemory(run, move) };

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

function tagFormation(pieces, formationId) {
  return pieces.map((piece) => (piece.owner === PLAYERS.enemy ? { ...piece, formationId } : piece));
}

function finishChainQueue(state) {
  return evaluateState({
    ...state,
    chainQueue: null,
    turn: PLAYERS.enemy,
  });
}
