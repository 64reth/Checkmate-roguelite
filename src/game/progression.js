import { PHASES } from './constants.js';

export const BASE_ROUND_MOVES = 12;

export const PROGRESSION_TRACK = [
  { id: 'n1', type: 'battle', label: 'Battle' },
  { id: 'n2', type: 'shop', label: 'Shop' },
  { id: 'n3', type: 'battle', label: 'Battle' },
  { id: 'n4', type: 'elite', label: 'Elite' },
  { id: 'n5', type: 'shop', label: 'Shop' },
  { id: 'n6', type: 'battle', label: 'Battle' },
  { id: 'n7', type: 'boss', label: 'Boss' },
];

const STREAK_REFUNDS = [
  { threshold: 3, moves: 1 },
  { threshold: 5, moves: 2 },
  { threshold: 10, moves: 3 },
];

export function createProgressionRunState() {
  const round = 1;
  return {
    track: PROGRESSION_TRACK,
    trackIndex: 0,
    completedNodes: [],
    round,
    totalScore: 0,
    roundScore: 0,
    roundQuota: getRoundQuota(round),
    movesLeft: BASE_ROUND_MOVES,
    baseMoves: BASE_ROUND_MOVES,
    claimedMoveRefunds: [],
    consecutiveSingleCaptures: 0,
  };
}

export function getCurrentNode(run = {}) {
  const track = run.track ?? PROGRESSION_TRACK;
  return track[run.trackIndex ?? 0] ?? null;
}

export function getNextNode(run = {}) {
  const track = run.track ?? PROGRESSION_TRACK;
  return track[(run.trackIndex ?? 0) + 1] ?? null;
}

export function isCombatNode(node) {
  return ['battle', 'elite', 'boss'].includes(node?.type);
}

export function getRoundQuota(round = 1) {
  if (round <= 1) return 2500;
  if (round === 2) return 6000;
  if (round === 3) return 12000;
  if (round === 4) return 22000;
  return Math.floor(22000 * Math.pow(1.52, round - 4));
}

export function getNodeQuotaMultiplier(node) {
  if (node?.type === 'boss') return 1.45;
  if (node?.type === 'elite') return 1.22;
  return 1;
}

export function getQuotaForNode(round, node) {
  return Math.floor(getRoundQuota(round) * getNodeQuotaMultiplier(node));
}

export function addScoreToRound(state, amount) {
  if (!amount) return state;

  return {
    ...state,
    score: state.score + amount,
    run: {
      ...state.run,
      totalScore: (state.run.totalScore ?? state.score ?? 0) + amount,
      roundScore: (state.run.roundScore ?? 0) + amount,
    },
  };
}

export function spendPlayerMove(state, amount = 1) {
  return {
    ...state,
    run: {
      ...state.run,
      movesLeft: Math.max(0, (state.run.movesLeft ?? BASE_ROUND_MOVES) - amount),
    },
  };
}

export function resetMoveRefunds(run) {
  return {
    ...run,
    claimedMoveRefunds: [],
    consecutiveSingleCaptures: 0,
  };
}

export function applyCaptureMoveRefunds(state, captureCount, streakLevel) {
  let movesGained = 0;
  const claimed = new Set(state.run.claimedMoveRefunds ?? []);
  const nextClaimed = [...claimed];
  const singleCaptures = captureCount === 1 ? (state.run.consecutiveSingleCaptures ?? 0) + 1 : 0;

  if (singleCaptures > 0 && singleCaptures % 3 === 0) {
    movesGained += 1;
  }

  STREAK_REFUNDS.forEach((refund) => {
    if (streakLevel >= refund.threshold && !claimed.has(refund.threshold)) {
      movesGained += refund.moves;
      nextClaimed.push(refund.threshold);
    }
  });

  return {
    ...state,
    run: {
      ...state.run,
      movesLeft: (state.run.movesLeft ?? 0) + movesGained,
      claimedMoveRefunds: nextClaimed,
      consecutiveSingleCaptures: singleCaptures,
    },
    messageAddOn: movesGained > 0 ? `${state.messageAddOn ?? ''} +${movesGained} moves from streak.` : state.messageAddOn,
  };
}

export function markNonCaptureAction(run) {
  return resetMoveRefunds({
    ...run,
    recentChain: 0,
    lastActionCapture: false,
    chainRelayPrimed: false,
  });
}

export function prepareCombatRoundRun(run, node = getCurrentNode(run)) {
  const round = run.round ?? 1;
  return {
    ...run,
    roundScore: 0,
    roundQuota: getQuotaForNode(round, node),
    movesLeft: run.baseMoves ?? BASE_ROUND_MOVES,
    claimedMoveRefunds: [],
    consecutiveSingleCaptures: 0,
    firstDeploymentThisWave: false,
    deploymentsUsed: 0,
    warChestClaimed: false,
    verticalDoctrineClaimed: false,
    chainRelayPrimed: false,
    lastActionCapture: false,
    backlineSavedThisWave: false,
    claimedTurnRefund: false,
    firstCaptureTaken: false,
    activeFormationId: null,
    formationKills: 0,
    formationsSpawned: 0,
    shopOffers: [],
  };
}

export function completeCurrentNode(run) {
  const node = getCurrentNode(run);
  const completedNodes = [...new Set([...(run.completedNodes ?? []), node?.id].filter(Boolean))];
  return {
    ...run,
    completedNodes,
    trackIndex: (run.trackIndex ?? 0) + 1,
  };
}

export function getRoundClearCoinBonus(run = {}) {
  const node = getCurrentNode(run);
  const base = node?.type === 'boss' ? 10 : node?.type === 'elite' ? 7 : 4;
  return base + Math.floor(((run.round ?? 1) - 1) / 2);
}

export function getRoundClearMessage(run = {}, coinBonus = 0) {
  const node = getCurrentNode(run);
  const label = node?.label ?? 'Round';
  return `${label} cleared. Quota hit with ${run.movesLeft ?? 0} moves left. +${coinBonus} coins.`;
}

export function isRoundClear(state) {
  return state.phase === PHASES.playing && (state.run.roundScore ?? 0) >= (state.run.roundQuota ?? Infinity);
}
