import { BOARD_SIZE, PIECE_DIRECTIONS, PLAYERS } from './constants.js';
import { clonePieces, getPieceAt, isInsideBoard } from './board.js';
import { getPieceType } from './pieceTypes.js';

function directionsFor(piece, modifiers = {}) {
  const pieceType = getPieceType(piece.type);
  let directions = piece.king ? PIECE_DIRECTIONS.king : PIECE_DIRECTIONS[piece.owner];

  if (piece.owner === PLAYERS.player && pieceType.backwardCapture && modifiers.forCapture) directions = PIECE_DIRECTIONS.king;
  if (piece.owner === PLAYERS.player && modifiers.lastStand) directions = PIECE_DIRECTIONS.king;
  if (piece.owner === PLAYERS.player && modifiers.bloodCompass && modifiers.comboLevel > 0) directions = PIECE_DIRECTIONS.king;

  if (modifiers.forCapture) {
    directions = appendCaptureDirections(directions, modifiers.captureDirections);
    if (piece.owner === PLAYERS.player) {
      directions = appendCaptureDirections(directions, [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]);
    }
  }

  return directions;
}

function appendCaptureDirections(directions, additions = []) {
  const seen = new Set(directions.map(([rowStep, colStep]) => `${rowStep},${colStep}`));
  const nextDirections = [...directions];

  additions.forEach(([rowStep, colStep]) => {
    const key = `${rowStep},${colStep}`;
    if (!seen.has(key)) {
      seen.add(key);
      nextDirections.push([rowStep, colStep]);
    }
  });

  return nextDirections;
}

export function getMovesForPiece(pieces, piece, modifiers = {}) {
  const captures = getCapturesForPiece(pieces, piece, modifiers);
  if (captures.length > 0) return captures;

  return directionsFor(piece, { ...modifiers, forCapture: false })
    .map(([rowStep, colStep]) => ({
      type: 'move',
      from: { row: piece.row, col: piece.col },
      to: { row: piece.row + rowStep, col: piece.col + colStep },
      capturedPieceId: null,
    }))
    .filter((move) => isInsideBoard(move.to.row, move.to.col))
    .filter((move) => !isVoidCell(modifiers, move.to.row, move.to.col))
    .filter((move) => !getPieceAt(pieces, move.to.row, move.to.col));
}

export function getCapturesForPiece(pieces, piece, modifiers = {}) {
  const pieceType = getPieceType(piece.type);

  return directionsFor(piece, { ...modifiers, forCapture: true })
    .flatMap(([rowStep, colStep]) => {
      const jumpedRow = piece.row + rowStep;
      const jumpedCol = piece.col + colStep;
      const landingRow = piece.row + rowStep * 2;
      const landingCol = piece.col + colStep * 2;
      const jumpedPiece = getPieceAt(pieces, jumpedRow, jumpedCol);

      if (!isInsideBoard(landingRow, landingCol) || isVoidCell(modifiers, landingRow, landingCol) || !jumpedPiece || jumpedPiece.owner === piece.owner) {
        return [];
      }

      if (getPieceAt(pieces, landingRow, landingCol)) return [];

      const moves = [{
        type: 'capture',
        from: { row: piece.row, col: piece.col },
        to: { row: landingRow, col: landingCol },
        jumped: { row: jumpedRow, col: jumpedCol },
        capturedPieceId: jumpedPiece.id,
        captureDirection: [rowStep, colStep],
      }];

      const extendedRow = piece.row + rowStep * 3;
      const extendedCol = piece.col + colStep * 3;
      if (
        piece.owner === PLAYERS.player &&
        (modifiers.vaultGear || pieceType.vaultCapture) &&
        isInsideBoard(extendedRow, extendedCol) &&
        !isVoidCell(modifiers, extendedRow, extendedCol) &&
        !getPieceAt(pieces, extendedRow, extendedCol)
      ) {
        moves.push({
          type: 'capture',
          from: { row: piece.row, col: piece.col },
          to: { row: extendedRow, col: extendedCol },
          jumped: { row: jumpedRow, col: jumpedCol },
          capturedPieceId: jumpedPiece.id,
          perk: 'vault-gear',
          captureDirection: [rowStep, colStep],
        });
      }

      return moves;
    })
    .filter(Boolean);
}

function isVoidCell(modifiers, row, col) {
  return false;
}

export function getLegalMovesForOwner(pieces, owner, forcedPieceId = null, modifiers = {}) {
  const ownerPieces = pieces.filter((piece) => piece.owner === owner);
  const candidates = forcedPieceId ? ownerPieces.filter((piece) => piece.id === forcedPieceId) : ownerPieces;
  const captureMoves = candidates.flatMap((piece) =>
    getCapturesForPiece(pieces, piece, modifiers).map((move) => ({ ...move, pieceId: piece.id })),
  );

  if (captureMoves.length > 0) return captureMoves;
  if (forcedPieceId) return [];

  return ownerPieces.flatMap((piece) => getMovesForPiece(pieces, piece, modifiers).map((move) => ({ ...move, pieceId: piece.id })));
}

export function ownerHasCapture(pieces, owner, modifiers = {}) {
  return pieces.some((piece) => piece.owner === owner && getCapturesForPiece(pieces, piece, modifiers).length > 0);
}

export function applyMove(pieces, move, modifiers = {}) {
  let promoted = false;
  const capturedPiece = pieces.find((piece) => piece.id === move.capturedPieceId);
  const shieldAbsorbsCapture = capturedPiece?.owner === PLAYERS.player && capturedPiece.shielded;
  const nextPieces = clonePieces(pieces)
    .filter((piece) => piece.id !== move.capturedPieceId || shieldAbsorbsCapture)
    .map((piece) => {
      if (piece.id === move.capturedPieceId && shieldAbsorbsCapture) {
        return { ...piece, shielded: false };
      }

      if (piece.id !== move.pieceId) return piece;

      const shouldPromote =
        !piece.king &&
        ((piece.owner === PLAYERS.player && move.to.row === 0) ||
          (piece.owner === PLAYERS.enemy && move.to.row === BOARD_SIZE - 1));

      promoted = shouldPromote;
      return {
        ...piece,
        row: move.to.row,
        col: move.to.col,
        king: piece.king || shouldPromote,
      };
    });

  const movedPiece = nextPieces.find((piece) => piece.id === move.pieceId);
  const followUpCaptures = move.type === 'capture' && movedPiece ? getCapturesForPiece(nextPieces, movedPiece, modifiers) : [];

  return {
    pieces: nextPieces,
    promoted,
    followUpCaptures,
    shieldBlocked: Boolean(shieldAbsorbsCapture),
    capturedRemoved: Boolean(move.capturedPieceId && !shieldAbsorbsCapture),
  };
}
