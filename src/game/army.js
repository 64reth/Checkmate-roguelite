import { BOARD_SIZE, PLAYERS } from './constants.js';
import { createPiece, getPieceAt } from './board.js';
import { getPieceType, PLAYER_ARCHETYPES } from './pieceTypes.js';
import { getLegalMovesForOwner } from './rules.js';

export const ARMY_LIMITS = {
  armyCap: 10,
  activeCap: 5,
  reserveCap: 6,
};

export const RECRUITABLE_PIECES = PLAYER_ARCHETYPES.map((type) => ({
  type,
  ...getPieceType(type),
}));

export function createInitialArmy() {
  return {
    armyCap: ARMY_LIMITS.armyCap,
    activeCap: ARMY_LIMITS.activeCap,
    reserveCap: ARMY_LIMITS.reserveCap,
    selectedReserveId: null,
    reserve: [
      createReservePiece('r1', 'lancer'),
      createReservePiece('r2', 'scout'),
      createReservePiece('r3', 'broker'),
    ],
  };
}

export function createReservePiece(id, type) {
  const meta = getPieceType(type);
  return {
    id,
    owner: PLAYERS.player,
    type,
    name: meta.name,
    king: false,
    shielded: Boolean(meta.startsShielded),
  };
}

export function hydrateArmy(army = {}) {
  return {
    ...createInitialArmy(),
    ...army,
    reserve: Array.isArray(army.reserve) ? army.reserve : createInitialArmy().reserve,
  };
}

export function getArmyCount(state) {
  const active = state.pieces.filter((piece) => piece.owner === PLAYERS.player).length;
  const reserve = state.army.reserve.length;
  return { active, reserve, total: active + reserve };
}

export function canSelectReserve(state, reserveId) {
  return (
    state.phase === 'playing' &&
    state.turn === PLAYERS.player &&
    !state.forcedPieceId &&
    !playerMustCapture(state) &&
    state.army.reserve.some((piece) => piece.id === reserveId) &&
    deploymentsRemaining(state) > 0 &&
    getDeployableCells(state).length > 0
  );
}

export function getDeployableCells(state) {
  if (state.phase !== 'playing' || state.turn !== PLAYERS.player || state.forcedPieceId) return [];
  if (playerMustCapture(state)) return [];
  if (getArmyCount(state).active >= state.army.activeCap) return [];
  if (deploymentsRemaining(state) <= 0) return [];

  const cells = [];
  for (let row = BOARD_SIZE - 2; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if ((row + col) % 2 === 0 || getPieceAt(state.pieces, row, col)) continue;
      if (isVoidCell(state, row, col)) continue;
      cells.push({ row, col, type: 'deploy' });
    }
  }
  return cells;
}

function isVoidCell(state, row, col) {
  return false;
}

function playerMustCapture(state) {
  return getLegalMovesForOwner(state.pieces, PLAYERS.player).some((move) => move.type === 'capture');
}

export function deployReservePiece(state, row, col) {
  const reservePiece = state.army.reserve.find((piece) => piece.id === state.army.selectedReserveId);
  const deployable = getDeployableCells(state).some((cell) => cell.row === row && cell.col === col);
  if (!reservePiece || !deployable) return { ...state, lastDeployedPieceId: null };

  const piece = createPiece(reservePiece.id.replace('r', 'p-reserve-'), PLAYERS.player, row, col, reservePiece.king, reservePiece.type);
  const deployedPiece = { ...piece, shielded: reservePiece.shielded, fresh: true };

  return {
    ...state,
    pieces: [...state.pieces, deployedPiece],
    army: {
      ...state.army,
      reserve: state.army.reserve.filter((candidate) => candidate.id !== reservePiece.id),
      selectedReserveId: null,
    },
    selectedPieceId: null,
    combo: state.combo,
    turn: PLAYERS.enemy,
    lastDeployedPieceId: deployedPiece.id,
    message: `${reservePiece.name} deployed. The army reshapes the board.`,
    eventId: state.eventId + 1,
  };
}

export function deploymentsRemaining(state) {
  const limit = (state.run?.deploymentsPerWave ?? 1) + (state.run?.relics?.includes('reinforcement-doctrine') ? 1 : 0);
  return Math.max(0, limit - (state.run?.deploymentsUsed ?? 0));
}
