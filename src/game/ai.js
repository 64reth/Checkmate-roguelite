import { PLAYERS } from './constants.js';
import { getLegalMovesForOwner, getMovesForPiece } from './rules.js';

export function chooseEnemyMove(pieces, forcedPieceId = null, run = {}) {
  // Only kings actively hunt.
  // Regular enemies are formation pressure and do not take tactical turns.

  const legalMoves = getLegalMovesForOwner(
    pieces,
    PLAYERS.enemy,
    forcedPieceId,
    { voidCells: run.voidCells ?? [] },
  );

  // Kings only
  let kingMoves = legalMoves.filter((move) => {
    const piece = pieces.find((p) => p.id === move.pieceId);
    return piece?.king;
  });

  if (kingMoves.length === 0 && !forcedPieceId) {
    kingMoves = pieces
      .filter((piece) => piece.owner === PLAYERS.enemy && piece.king)
      .flatMap((piece) =>
        getMovesForPiece(pieces, piece, { voidCells: run.voidCells ?? [] }).map((move) => ({ ...move, pieceId: piece.id })),
      );
  }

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
    move: choosePressureMove(kingMoves, pieces, run),
    seed: undefined,
  };
}

export function recordEnemyMoveMemory(run = {}, move) {
  if (!move) return run.kingMoveMemory ?? {};
  return {
    ...(run.kingMoveMemory ?? {}),
    [move.pieceId]: {
      from: move.from,
      to: move.to,
    },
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

function choosePressureMove(moves, pieces, run) {
  const playerPieces = pieces.filter((piece) => piece.owner === PLAYERS.player);
  const huntingMoves = moves
    .map((move) => ({
      ...move,
      score: huntScore(move, pieces, playerPieces, run),
    }))
    .sort((a, b) => b.score - a.score);

  const best = huntingMoves[0];
  if (!best) return null;

  const currentDistance = closestPlayerDistance(best.from, playerPieces);
  const nextDistance = closestPlayerDistance(best.to, playerPieces);
  if (nextDistance < currentDistance || best.to.row >= best.from.row) return best;

  return huntingMoves.find((move) => move.to.row < move.from.row) ?? best;
}

function huntScore(move, pieces, playerPieces, run) {
  const currentDistance = closestPlayerDistance(move.from, playerPieces);
  const nextDistance = closestPlayerDistance(move.to, playerPieces);
  const memory = run.kingMoveMemory?.[move.pieceId];
  const repeatsLastTile = memory?.from?.row === move.to.row && memory?.from?.col === move.to.col;

  return (
    (currentDistance - nextDistance) * 70 +
    move.to.row * 12 +
    centrePressureScore(move) +
    forwardThreatScore(move) -
    (repeatsLastTile ? 120 : 0) +
    adjacentPlayerPressure(move, playerPieces) * 18 +
    seededTieBreak(move, pieces)
  );
}

function closestPlayerDistance(tile, playerPieces) {
  if (playerPieces.length === 0) return 0;
  return Math.min(...playerPieces.map((piece) => Math.abs(piece.row - tile.row) + Math.abs(piece.col - tile.col)));
}

function adjacentPlayerPressure(move, playerPieces) {
  return playerPieces.filter((piece) => Math.abs(piece.row - move.to.row) <= 1 && Math.abs(piece.col - move.to.col) <= 1).length;
}

function seededTieBreak(move, pieces) {
  return (pieces.length * 13 + move.to.row * 5 + move.to.col * 7) % 11;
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
