import { PLAYERS } from './constants.js';
import { getLegalMovesForOwner } from './rules.js';

export function chooseEnemyMove(pieces, forcedPieceId = null) {
  // Only kings actively hunt.
  // Regular enemies are formation pressure and do not take tactical turns.

  const legalMoves = getLegalMovesForOwner(
    pieces,
    PLAYERS.enemy,
    forcedPieceId,
  );

  // Kings only
  const kingMoves = legalMoves.filter((move) => {
    const piece = pieces.find((p) => p.id === move.pieceId);
    return piece?.king;
  });

  if (kingMoves.length === 0) {
    return {
      move: null,
      seed: undefined,
    };
  }

  // Kings prioritise captures
  const captures = kingMoves.filter(
    (move) => move.type === 'capture',
  );

  if (captures.length > 0) {
    return {
      move: chooseBestCapture(captures, pieces),
      seed: undefined,
    };
  }

  // Otherwise kings slowly advance toward pressure lanes
  return {
    move: choosePressureMove(kingMoves),
    seed: undefined,
  };
}

function chooseBestCapture(captures, pieces) {
  return [...captures]
    .map((move) => ({
      ...move,
      score: captureThreatScore(move, pieces),
    }))
    .sort((a, b) => b.score - a.score)[0];
}

function choosePressureMove(moves) {
  return [...moves]
    .map((move) => ({
      ...move,
      score:
        move.to.row * 20 + // aggressively move downward
        centrePressureScore(move) +
        forwardThreatScore(move),
    }))
    .sort((a, b) => b.score - a.score)[0];
}

function centrePressureScore(move) {
  return 10 - Math.abs(2.5 - move.to.col) * 3;
}

function forwardThreatScore(move) {
  // Reward kings for entering dangerous pressure zones.
  // Hunters should feel scary, not cautious.
  return move.to.row >= 3 ? 25 : 0;
}

function captureThreatScore(move, pieces) {
  const jumped = pieces.find(
    (piece) => piece.id === move.capturedPieceId,
  );

  if (!jumped) return 0;

  return (
    200 + // kings strongly prefer any capture
    jumped.row * 10 +
    (jumped.king ? 40 : 0)
  );
}