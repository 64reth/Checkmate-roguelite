import React from 'react';
import { buildBoard } from '../game/board.js';
import { getCrushThreatCells } from '../game/spawning.js';
import Cell from './Cell.jsx';

export default function Board({ state, selectedMoves, selectedRoutes, deployableCells, selectablePieceIds, onCellClick, onPieceClick, onPieceHover, onPieceLeave }) {
  const board = buildBoard(state.pieces);
  const lastMovePieceId = state.lastMove?.pieceId;
  const lastTarget = state.lastMove?.to;
  const crushThreatCells = getCrushThreatCells(state.pieces);

  const recommendedRoute = selectedRoutes.find((route) => route.recommended) ?? selectedRoutes[0] ?? null;

  return (
    <div className={`board combo-${state.combo.current}`} role="grid">
      {recommendedRoute && <RouteLine route={recommendedRoute} />}
      {board.map((row, rowIndex) =>
        row.map((piece, colIndex) => {
          const legalMove = selectedMoves.find((move) => move.to.row === rowIndex && move.to.col === colIndex);
          const routePreview = getRoutePreview(selectedRoutes, rowIndex, colIndex);
          const deployable = deployableCells.find((cell) => cell.row === rowIndex && cell.col === colIndex);
          const voided = (state.voidCells ?? []).some((cell) => cell.row === rowIndex && cell.col === colIndex);
          const crushThreat = crushThreatCells.some((cell) => cell.row === rowIndex && cell.col === colIndex);
          const isLastTarget = lastTarget?.row === rowIndex && lastTarget?.col === colIndex;

          return (
            <Cell
              key={`${rowIndex}-${colIndex}`}
              row={rowIndex}
              col={colIndex}
              piece={piece}
              selected={piece?.id === state.selectedPieceId}
              selectable={piece ? selectablePieceIds.includes(piece.id) : false}
              legalMove={legalMove}
              routePreview={routePreview}
              deployable={deployable}
              voided={voided}
              crushThreat={crushThreat}
              lastMove={isLastTarget || piece?.id === lastMovePieceId}
              onCellClick={onCellClick}
              onPieceClick={onPieceClick}
              onPieceHover={onPieceHover}
              onPieceLeave={onPieceLeave}
            />
          );
        }),
      )}
    </div>
  );
}

function getRoutePreview(routes, row, col) {
  const endpoint = routes.find((route) => route.landing.row === row && route.landing.col === col);
  const captured = routes.find((route) => route.moves.some((move) => move.jumped.row === row && move.jumped.col === col));
  const path = routes.find((route) => route.path.some((tile) => tile.row === row && tile.col === col));

  if (!endpoint && !captured && !path) return null;
  return {
    endpoint,
    captured,
    path,
  };
}


function RouteLine({ route }) {
  if (!route?.path?.length) return null;

  const points = route.path
    .map((tile) => `${((tile.col + 0.5) / 6) * 100},${((tile.row + 0.5) / 6) * 100}`)
    .join(' ');

  return (
    <svg className="route-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}
