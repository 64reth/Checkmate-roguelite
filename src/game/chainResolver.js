import { BOARD_SIZE, PLAYERS } from './constants.js';
import { getPieceById } from './board.js';
import { applyMove, getCapturesForPiece } from './rules.js';
import { getComboScore } from './comboSystem.js';
import { getCaptureScore, getComboStartBonus, getRuleModifiers, getSpecialCaptureBonus } from './perks.js';
import { getCaptureCoinReward, getCaptureStreakBonus, getChainCoinBonus } from './shop.js';

export function getCaptureRoutes(state, pieceId) {
  const piece = getPieceById(state.pieces, pieceId);
  if (!piece || piece.owner !== PLAYERS.player) return [];

  const routes = buildRoutes(state, piece, [], state.pieces, state.combo.current);
  return routes
    .map((route, index) => ({
      ...route,
      id: `${pieceId}-route-${index}`,
      recommended: false,
      rank: getRouteRank(route),
    }))
    .sort((a, b) => b.rank - a.rank)
    .map((route, index) => ({ ...route, recommended: index === 0 }));
}

export function getRecommendedRoute(routes) {
  return routes.find((route) => route.recommended) ?? routes[0] ?? null;
}

export function evaluateChainOpportunity(state) {
  const routes = state.pieces
    .filter((piece) => piece.owner === PLAYERS.player)
    .flatMap((piece) => getCaptureRoutes(state, piece.id));
  const longestRoute = routes[0] ?? null;
  const playerCount = state.pieces.filter((piece) => piece.owner === PLAYERS.player).length;
  const enemyCount = state.pieces.filter((piece) => piece.owner === PLAYERS.enemy).length;

  return {
    longestChain: longestRoute?.comboLength ?? 0,
    hasDouble: routes.some((route) => route.comboLength >= 2),
    hasTriple: routes.some((route) => route.comboLength >= 3),
    hasHuge: routes.some((route) => route.comboLength >= 4),
    enemyDensity: enemyCount / (BOARD_SIZE * BOARD_SIZE),
    enemyCount,
    playerCount,
    threat: state.run?.pressure ?? 1,
    recommendedRoute: longestRoute,
  };
}

function buildRoutes(state, piece, moves, pieces, comboStart) {
  const routeState = { ...state, pieces, combo: { ...state.combo, current: comboStart + moves.length } };
  const captures = getCapturesForPiece(pieces, piece, getRuleModifiers(routeState));

  if (captures.length === 0) {
    return moves.length > 0 ? [createRoute(state, moves, pieces, comboStart)] : [];
  }

  return captures.flatMap((capture) => {
    const move = { ...capture, pieceId: piece.id };
    const moved = applyMove(pieces, move, getRuleModifiers(routeState));
    const movedPiece = getPieceById(moved.pieces, piece.id);
    if (!movedPiece) return [];
    return buildRoutes(state, movedPiece, [...moves, move], moved.pieces, comboStart);
  });
}

function createRoute(state, moves, finalPieces, comboStart) {
  let score = 0;
  let coins = 0;
  let combo = comboStart;
  let previewPieces = state.pieces;
  let previewRun = { ...state.run };

  moves.forEach((move) => {
    const previewState = { ...state, pieces: previewPieces, run: previewRun, combo: { ...state.combo, current: combo } };
    const capturedPiece = getPieceById(previewPieces, move.capturedPieceId);
    const mover = getPieceById(previewPieces, move.pieceId);
    combo +=
      1 +
      getComboStartBonus(previewState) +
      getSpecialCaptureBonus(capturedPiece) +
      getCaptureStreakBonus(previewState, move);
    score += getCaptureScore(getComboScore(combo), previewState, move, combo);
    if (mover?.fresh) score += 75;
    coins += getCaptureCoinReward(previewState, move, combo);

    const moved = applyMove(previewPieces, move, getRuleModifiers(previewState));
    previewPieces = moved.pieces.map((piece) => (piece.id === move.pieceId ? { ...piece, fresh: false } : piece));
    previewRun = {
      ...previewRun,
      firstCaptureTaken: true,
      verticalDoctrineClaimed:
        previewRun.verticalDoctrineClaimed ||
        (previewRun.relics?.includes('vertical-doctrine') && move.captureDirection?.[1] === 0),
      chainRelayPrimed: mover?.fresh ? false : previewRun.chainRelayPrimed,
    };
  });

  coins += getChainCoinBonus({ ...state, pieces: previewPieces, run: previewRun, combo: { ...state.combo, current: combo } }, moves.length, combo);

  const landing = moves[moves.length - 1].to;
  const captured = moves.map((move) => move.capturedPieceId);
  const path = moves.flatMap((move) => [move.from, move.to]);

  return {
    moves,
    path,
    captured,
    landing,
    comboLength: moves.length,
    projectedStreak: combo,
    estimatedScore: score,
    estimatedCoins: coins,
    estimatedMomentum: Math.min(20, state.run.momentum + moves.length + Math.floor(moves.length / 2)),
    safety: getLandingSafety(finalPieces, landing),
    synergy:
      moves.some((move) => move.perk) ||
      moves.some((move) => move.captureDirection?.[0] === 0 || move.captureDirection?.[1] === 0)
        ? 1
        : 0,
  };
}

function getRouteRank(route) {
  return route.comboLength * 1000 + route.estimatedScore * 3 + route.safety * 20 + route.synergy * 50;
}

function getLandingSafety(pieces, landing) {
  const enemyThreats = pieces.filter((piece) => piece.owner === PLAYERS.enemy).filter((enemy) => {
    const rowDistance = Math.abs(enemy.row - landing.row);
    const colDistance = Math.abs(enemy.col - landing.col);
    return rowDistance === 1 && colDistance === 1;
  }).length;
  const edgeBonus = landing.row === 0 || landing.col === 0 || landing.row === BOARD_SIZE - 1 || landing.col === BOARD_SIZE - 1 ? 1 : 0;
  return Math.max(0, 4 - enemyThreats + edgeBonus);
}
