import React from 'react';
import { getPieceType } from '../game/pieceTypes.js';

export default function ReservePanel({ state, onSelectReserve }) {
  const reserve = state.army?.reserve ?? [];

  return (
    <section className="reserve-panel" aria-label="Reserve pieces">
      <div className="reserve-header">
        <span>Reserve</span>
        <strong>{reserve.length}/{state.army?.reserveCap ?? 0}</strong>
      </div>
      <div className="reserve-list">
        {reserve.length === 0 ? (
          <p>Empty reserve</p>
        ) : (
          reserve.map((piece) => {
            const meta = getPieceType(piece.type);
            const selected = state.army?.selectedReserveId === piece.id;

            return (
              <button
                key={piece.id}
                className={`reserve-card ${selected ? 'selected' : ''}`}
                draggable
                onClick={() => onSelectReserve(piece.id)}
                onDragStart={() => onSelectReserve(piece.id)}
              >
                <span>{meta.glyph || '•'}</span>
                <strong>{piece.name ?? meta.name}</strong>
                <small>{meta.role}</small>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
