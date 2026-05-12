import React from 'react';
import { getPerkById } from '../game/perks.js';

export default function PerkChoices({ state, onChoosePerk }) {
  const choices = (state.run?.perkChoices ?? []).map(getPerkById).filter(Boolean);

  if (choices.length === 0) return null;

  return (
    <section className="perk-draft" aria-label="Choose a perk">
      <div className="perk-draft-header">
        <span>Wave Reward</span>
        <strong>Choose 1</strong>
      </div>
      <div className="perk-choice-grid">
        {choices.map((perk) => (
          <button key={perk.id} className="perk-choice" onClick={() => onChoosePerk(perk.id)}>
            <span>{perk.hook}</span>
            <strong>{perk.name}</strong>
            <p>{perk.text}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
