import React from 'react';
import { PHASES } from '../game/constants.js';
import { getVisibleShopOffers } from '../game/shop.js';

export default function ShopPanel({ state, onBuy, onContinue }) {
  if (state.phase !== PHASES.shop) return null;

  const offers = getVisibleShopOffers(state.run);
  const coins = state.run.coins ?? 0;

  return (
    <div className="shop-modal-backdrop" role="presentation">
      <section className="shop-modal" aria-label="Between-wave shop">
        <div className="shop-header">
          <div>
            <span>Between-Wave Supply Shop</span>
            <strong>{coins} coins</strong>
            <p>Buy recruits, relics, and tactical tools before starting the next wave.</p>
          </div>

          <button type="button" className="start-wave-button" onClick={onContinue}>
            Start Next Wave
          </button>
        </div>

        <div className="shop-offers">
          {offers.map((item) => {
            const affordable = coins >= item.price;

            return (
              <article key={item.id} className={`shop-card ${affordable ? '' : 'locked'}`}>
                <span>{item.type}</span>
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
