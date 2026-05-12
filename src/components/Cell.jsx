import React from 'react';
import Piece from './Piece.jsx';

export default function Cell({ row, col, piece, selected, selectable, legalMove, routePreview, deployable, lastMove, onCellClick, onPieceClick, onPieceHover, onPieceLeave }) {
  const dark = (row + col) % 2 === 1;
  const classes = [
    'cell',
    dark ? 'dark' : 'light',
    legalMove ? `legal ${legalMove.type}` : '',
    routePreview?.path ? 'route-path' : '',
    routePreview?.captured ? 'route-captured' : '',
    routePreview?.endpoint ? 'route-endpoint' : '',
    routePreview?.endpoint?.recommended ? 'recommended-route' : '',
    deployable ? 'deployable' : '',
    lastMove ? 'last-target' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      className={classes}
      onClick={() => onCellClick(row, col)}
      onDragOver={(event) => {
        if (deployable) event.preventDefault();
      }}
      onDrop={() => {
        if (deployable) onCellClick(row, col);
      }}
      aria-label={`row ${row + 1}, column ${col + 1}`}
    >
      {legalMove && <span className="move-ring" />}
      {routePreview?.endpoint && (
        <span className="route-badge">
          {routePreview.endpoint.comboLength}x +{routePreview.endpoint.estimatedScore} C{routePreview.endpoint.estimatedCoins} M
          {routePreview.endpoint.estimatedMomentum}
        </span>
      )}
      {deployable && <span className="deploy-ring" />}
      {piece && (
        <span
          className="piece-hitbox"
          onMouseEnter={() => onPieceHover?.(piece.id)}
          onMouseLeave={() => onPieceLeave?.()}
          onFocus={() => onPieceHover?.(piece.id)}
          onBlur={() => onPieceLeave?.()}
          onClick={(event) => {
            event.stopPropagation();
            onPieceClick(piece.id);
          }}
        >
          <Piece piece={piece} selected={selected} selectable={selectable} lastMove={lastMove} />
        </span>
      )}
    </button>
  );
}
