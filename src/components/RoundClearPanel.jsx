import React from 'react';
import { PHASES } from '../game/constants.js';
import { getNextNode } from '../game/progression.js';

export default function RoundClearPanel({ state, onContinue }) {
  if (state.phase !== PHASES.roundClear) return null;

  const nextNode = getNextNode(state.run);

  return (
    <div className="shop-modal-backdrop" role="presentation">
      <section className="round-clear-modal" aria-label="Round cleared">
        <div className="shop-header">
          <div>
            <span>Quota Cleared</span>
            <strong>{state.run.roundScore}/{state.run.roundQuota}</strong>
            <p>{state.message}</p>
          </div>

          <button type="button" className="start-wave-button" onClick={onContinue}>
            {nextNode ? `Continue to ${nextNode.label}` : 'Finish Run'}
          </button>
        </div>
      </section>
    </div>
  );
}
