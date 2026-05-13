import React from 'react';
import { PHASES } from '../game/constants.js';
import { getRelicById, getVisibleShopOffers } from '../game/shop.js';
import { getNextNode } from '../game/progression.js';

export default function ShopPanel({ state, onBuy, onContinue }) {
  if (state.phase !== PHASES.shop) return null;

  const offers = getVisibleShopOffers(state.run);
  const coins = state.run.coins ?? 0;
  const ownedRelics = (state.run.relics ?? []).map(getRelicById).filter(Boolean);
  const nextNode = getNextNode(state.run);

  return (
    <div className="shop-modal-backdrop" role="presentation">
      <section className="shop-modal" aria-label="Between-wave shop">
        <div className="shop-header">
          <div>
            <span>Between-Wave Supply Shop</span>
            <strong>{coins} coins</strong>
            <p>Buy recruits, relics, and tactical tools before the next progression node.</p>
          </div>

          <button type="button" className="start-wave-button" onClick={onContinue}>
            {nextNode ? `Start ${nextNode.label}` : 'Finish Run'}
          </button>
        </div>

        <div className="owned-relics">
          <span>Owned Relics</span>
          {ownedRelics.length > 0 ? (
            <div>
              {ownedRelics.map((relic) => (
                <abbr key={relic.id} className={relic.rarity ?? 'common'} title={relic.text}>
                  {relic.name}
                </abbr>
              ))}
            </div>
          ) : (
            <p>None yet</p>
          )}
        </div>

        <div className="shop-offers">
          {offers.map((item) => {
            const affordable = coins >= item.price;

            return (
              <article key={item.id} className={`shop-card ${item.rarity ?? 'common'} ${affordable ? '' : 'locked'}`}>
                <span>{item.rarity ?? 'common'} {item.type}</span>
                <strong>{item.name}</strong>
                <p>{item.text}</p>

                <button type="button" disabled={!affordable} onClick={() => onBuy(item.id)}>
                  Buy {item.price}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
