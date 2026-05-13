import React from 'react';

import { getPieceType } from '../game/pieceTypes.js';

export default function Piece({ piece, selected, selectable, lastMove }) {
  const classes = [
    'piece',
    piece.owner,
    piece.type ?? 'soldier',
    piece.king ? 'king' : '',
    piece.fresh ? 'fresh' : '',
    piece.shieldFlash ? 'shield-break' : '',
    piece.crushFlash ? 'crush-hit' : '',
    selected ? 'selected' : '',
    selectable ? 'selectable' : '',
    lastMove ? 'last-move' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} aria-label={`${piece.owner}${piece.king ? ' king' : ''}`}>
      <span>{getPieceGlyph(piece)}</span>
      {piece.shielded && <i />}
      {piece.owner === 'enemy' && piece.type === 'bomber' && <b>{piece.fuse ?? 3}</b>}
    </div>
  );
}

function getPieceGlyph(piece) {
  const meta = getPieceType(piece.type);
  if (piece.owner === 'player' && meta.glyph) return meta.glyph;
  if (piece.king) return 'K';
  return meta.glyph;
}
