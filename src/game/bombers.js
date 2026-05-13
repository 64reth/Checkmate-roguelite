import { PLAYERS } from './constants.js';
import { getComboScore, registerCapture } from './comboSystem.js';
import { getCaptureScore } from './perks.js';
import { getCaptureCoinReward, hasRelic } from './shop.js';
import { addScoreToRound, applyCaptureMoveRefunds } from './progression.js';

export function tickBombersAfterPlayerTurn(state) {
  let nextState = {
    ...state,
    pieces: state.pieces.map((piece) =>
      piece.owner === PLAYERS.enemy && piece.type === 'bomber' ? { ...piece, fuse: Math.max(0, (piece.fuse ?? 3) - 1) } : piece,
    ),
  };

  const readyBombers = nextState.pieces.filter((piece) => piece.owner === PLAYERS.enemy && piece.type === 'bomber' && (piece.fuse ?? 0) <= 0);
  readyBombers.forEach((bomber) => {
    nextState = explodeBomber(nextState, bomber.id, 'Bomber fuse detonates.');
  });

  return nextState;
}

export function triggerCapturedBomber(state, capturedPiece) {
  if (!capturedPiece || capturedPiece.type !== 'bomber') return state;
  if (!hasRelic(state.run, 'deadman-trigger')) return state;
  return explodeBomber(
    { ...state, pieces: [...state.pieces, { ...capturedPiece, formationId: null }] },
    capturedPiece.id,
    'Deadman Trigger detonates the bomber.',
  );
}

export function explodeBomber(state, bomberId, message = 'Bomber detonates.') {
  const bomber = state.pieces.find((piece) => piece.id === bomberId);
  if (!bomber) return state;

  const blastTargets = state.pieces.filter(
    (piece) =>
      piece.owner === PLAYERS.enemy &&
      piece.id !== bomber.id &&
      Math.abs(piece.row - bomber.row) <= 1 &&
      Math.abs(piece.col - bomber.col) <= 1,
  );
  const removedIds = new Set([bomber.id, ...blastTargets.map((piece) => piece.id)]);
  const combo = blastTargets.reduce((nextCombo) => registerCapture(nextCombo, PLAYERS.player, 1), state.combo);
  const blastScore = blastTargets.reduce((sum, target, index) => {
    const comboLevel = state.combo.current + index + 1;
    return sum + getCaptureScore(getComboScore(comboLevel), state, { pieceId: bomber.id, capturedPieceId: target.id, to: bomber }, comboLevel);
  }, 0);
  const blastCoins = blastTargets.reduce((sum, target, index) => {
    const comboLevel = state.combo.current + index + 1;
    return sum + getCaptureCoinReward(state, { pieceId: bomber.id, capturedPieceId: target.id, to: bomber }, comboLevel);
  }, 0);

  const scoredState = addScoreToRound({
    ...state,
    pieces: state.pieces.filter((piece) => !removedIds.has(piece.id)),
    combo,
    run: {
      ...state.run,
      coins: (state.run.coins ?? 0) + blastCoins,
      formationKills:
        bomber.formationId === state.run.activeFormationId
          ? (state.run.formationKills ?? 0) + 1 + blastTargets.filter((target) => target.formationId === state.run.activeFormationId).length
          : (state.run.formationKills ?? 0) + blastTargets.filter((target) => target.formationId === state.run.activeFormationId).length,
      recentChain: Math.max(state.run.recentChain ?? 0, combo.current),
    },
    messageAddOn: `${state.messageAddOn ?? ''} ${message} +${blastTargets.length} blast captures.`,
  }, blastScore);

  return blastTargets.length > 0 ? applyCaptureMoveRefunds(scoredState, blastTargets.length, scoredState.combo.current) : scoredState;
}
