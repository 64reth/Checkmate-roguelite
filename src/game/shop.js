import { createReservePiece, getArmyCount } from './army.js';
import { PLAYERS } from './constants.js';
import { getPieceType } from './pieceTypes.js';

export const SHOP_INTERVAL = 3;

export const RELICS = [
  {
    id: 'crown-purse',
    name: 'Crown Purse',
    type: 'relic',
    price: 9,
    text: 'Kings earn +1 coin on capture.',
  },
  {
    id: 'chain-fund',
    name: 'Chain Fund',
    type: 'relic',
    price: 12,
    text: 'Every 3+ capture chain gives +5 coins.',
  },
  {
    id: 'reinforced-backline',
    name: 'Reinforced Backline',
    type: 'relic',
    price: 14,
    text: 'First piece lost each wave returns to reserve.',
  },
  {
    id: 'blood-interest',
    name: 'Blood Interest',
    type: 'relic',
    price: 11,
    text: 'Combo multiplier increases coin payout.',
  },
  {
    id: 'reserve-drill',
    name: 'Reserve Drill',
    type: 'relic',
    price: 10,
    text: 'First deployment each wave gives +1 momentum.',
  },
  {
    id: 'swarm-tax',
    name: 'Swarm Tax',
    type: 'relic',
    price: 8,
    text: 'When reinforcements enter, gain 1 coin per enemy.',
  },
  {
    id: 'sidewinder',
    name: 'Sidewinder',
    type: 'relic',
    price: 15,
    text: 'Player pieces can chain horizontal captures with diagonal jumps.',
  },
];

const RECRUITS = [
  { id: 'basic-piece', name: 'Basic Piece', type: 'recruit', pieceType: 'soldier', price: 4, text: 'Add a reliable chain base to reserve.' },
  { id: 'scout-recruit', name: 'Scout', type: 'recruit', pieceType: 'scout', price: 7, text: 'Backward captures create flexible routes.' },
  { id: 'lancer-recruit', name: 'Lancer', type: 'recruit', pieceType: 'lancer', price: 8, text: 'Vault landings open longer chain angles.' },
  { id: 'broker-recruit', name: 'Broker', type: 'recruit', pieceType: 'broker', price: 9, text: 'Captures convert pressure into score.' },
  { id: 'king-candidate', name: 'King Candidate', type: 'recruit', pieceType: 'soldier', king: true, price: 12, text: 'A crowned recruit ready for wild routes.' },
  { id: 'bomber-recruit', name: 'Bomber', type: 'recruit', pieceType: 'bomber', price: 10, text: 'A volatile recruit for future explosive builds.' },
];

const CONSUMABLES = [
  { id: 'rally-token', name: 'Rally Token', type: 'consumable', price: 5, text: 'Gain +2 momentum now.' },
  { id: 'signal-flare', name: 'Signal Flare', type: 'consumable', price: 6, text: 'Reduce threat and delay one incoming reinforcement.' },
];

export function createShopRunState() {
  return {
    coins: 3,
    relics: [],
    shopOffers: [],
    shopCount: 0,
    lastShopFrontline: 0,
    firstDeploymentThisWave: false,
    backlineSavedThisWave: false,
  };
}

export function hasRelic(run = {}, relicId) {
  return Array.isArray(run.relics) && run.relics.includes(relicId);
}

export function getRelicById(relicId) {
  return RELICS.find((relic) => relic.id === relicId) ?? null;
}

export function getShopItemById(itemId) {
  return getShopPool({ relics: [] }).find((item) => item.id === itemId) ?? null;
}

export function shouldOpenShop(run = {}) {
  const frontline = run.frontlineAdvances ?? 0;
  return frontline > 0 && frontline % SHOP_INTERVAL === 0 && run.lastShopFrontline !== frontline;
}

export function openShop(state) {
  const offers = createShopOffers(state.run);
  return {
    ...state,
    phase: 'shop',
    selectedPieceId: null,
    forcedPieceId: null,
    chainRoutes: [],
    chainQueue: null,
    enemyQueue: null,
    army: { ...state.army, selectedReserveId: null },
    run: {
      ...state.run,
      shopOffers: offers.map((offer) => offer.id),
      shopCount: (state.run.shopCount ?? 0) + 1,
      lastShopFrontline: state.run.frontlineAdvances ?? 0,
    },
    message: 'Frontline stall. Spend coins, then push back into the swarm.',
  };
}

export function closeShop(state) {
  return {
    ...state,
    phase: 'playing',
    run: { ...state.run, shopOffers: [] },
    message: 'Shop closed. The frontline keeps marching.',
  };
}

export function createShopOffers(run = {}, count = 5) {
  const pool = getShopPool(run);
  const seed = (run.spawnSeed ?? 17) + (run.shopCount ?? 0) * 101 + (run.coins ?? 0) * 7;
  return seededShuffle(pool, seed).slice(0, count);
}

export function getVisibleShopOffers(run = {}) {
  const ids = run.shopOffers ?? [];
  return ids.map(getShopItemById).filter(Boolean);
}

export function purchaseShopItem(state, itemId) {
  if (state.phase !== 'shop') return state;
  if (!state.run.shopOffers?.includes(itemId)) return state;

  const item = getShopItemById(itemId);
  if (!item) return state;
  if ((state.run.coins ?? 0) < item.price) {
    return { ...state, message: `${item.name} needs ${item.price} coins.` };
  }

  if (item.type === 'recruit') return purchaseRecruit(state, item);
  if (item.type === 'relic') return purchaseRelic(state, item);
  return purchaseConsumable(state, item);
}

export function getCaptureCoinReward(state, move, comboLevel) {
  const mover = state.pieces.find((piece) => piece.id === move.pieceId);
  let coins = 1;

  if (hasRelic(state.run, 'crown-purse') && mover?.king) coins += 1;
  if (hasRelic(state.run, 'blood-interest')) coins += Math.max(0, comboLevel - 1);

  return coins;
}

export function getChainCoinBonus(state, captureCount) {
  let coins = 0;
  if (captureCount >= 3) coins += 6;
  else if (captureCount >= 2) coins += 2;

  if (captureCount >= 3 && hasRelic(state.run, 'chain-fund')) coins += 5;
  return coins;
}

export function getSurvivalCoinBonus() {
  return 3;
}

export function getReinforcementCoinReward(run, spawned) {
  return hasRelic(run, 'swarm-tax') ? spawned : 0;
}

export function applyDeploymentRelics(state) {
  if (!hasRelic(state.run, 'reserve-drill') || state.run.firstDeploymentThisWave) return state;
  return {
    ...state,
    run: {
      ...state.run,
      momentum: Math.min(20, (state.run.momentum ?? 0) + 1),
      firstDeploymentThisWave: true,
    },
    message: `${state.message} Reserve Drill adds momentum.`,
  };
}

export function applyBacklineRelic(state, capturedPiece) {
  if (!capturedPiece || capturedPiece.owner !== PLAYERS.player) return state;
  if (capturedPiece.shielded) return state;
  if (!hasRelic(state.run, 'reinforced-backline') || state.run.backlineSavedThisWave) return state;
  if (state.army.reserve.length >= state.army.reserveCap) return state;

  const meta = getPieceType(capturedPiece.type);
  const reservePiece = createReservePiece(`r-save-${state.eventId}-${capturedPiece.id}`, capturedPiece.type);

  return {
    ...state,
    army: {
      ...state.army,
      reserve: [...state.army.reserve, { ...reservePiece, name: meta.name, king: capturedPiece.king }],
    },
    run: { ...state.run, backlineSavedThisWave: true },
    message: `${state.message} Reinforced Backline returns ${meta.name} to reserve.`,
  };
}

function purchaseRecruit(state, item) {
  const count = getArmyCount(state);
  if (count.total >= state.army.armyCap) return { ...state, message: 'Army cap reached. Deploy or lose pieces before recruiting.' };
  if (state.army.reserve.length >= state.army.reserveCap) return { ...state, message: 'Reserve is full. Deploy a piece before recruiting.' };

  const reservePiece = createReservePiece(`r-shop-${state.run.shopCount}-${item.id}-${state.run.coins}`, item.pieceType);
  return {
    ...state,
    army: {
      ...state.army,
      reserve: [...state.army.reserve, { ...reservePiece, name: item.name, king: Boolean(item.king) }],
    },
    run: finishPurchase(state.run, item),
    message: `${item.name} recruited to reserve.`,
  };
}

function purchaseRelic(state, item) {
  if (hasRelic(state.run, item.id)) return { ...state, message: `${item.name} is already active.` };
  return {
    ...state,
    run: {
      ...finishPurchase(state.run, item),
      relics: [...(state.run.relics ?? []), item.id],
    },
    message: `${item.name} locked in.`,
  };
}

function purchaseConsumable(state, item) {
  const run = finishPurchase(state.run, item);
  if (item.id === 'rally-token') {
    return {
      ...state,
      run: { ...run, momentum: Math.min(20, (state.run.momentum ?? 0) + 2) },
      message: 'Rally Token sparks +2 momentum.',
    };
  }

  return {
    ...state,
    run: {
      ...run,
      pressure: Math.max(1, (state.run.pressure ?? 1) - 1),
      reinforcementDelay: (state.run.queuedReinforcements ?? 0) > 0 ? Math.max(1, (state.run.reinforcementDelay ?? 0) + 1) : 0,
    },
    message: 'Signal Flare slows the next reinforcement push.',
  };
}

function finishPurchase(run, item) {
  return {
    ...run,
    coins: run.coins - item.price,
    shopOffers: run.shopOffers.filter((offerId) => offerId !== item.id),
  };
}

function getShopPool(run) {
  const ownedRelics = new Set(run.relics ?? []);
  return [
    ...RECRUITS,
    ...RELICS.filter((relic) => !ownedRelics.has(relic.id)),
    ...CONSUMABLES,
  ];
}

function seededShuffle(items, seed) {
  const nextItems = [...items];
  let value = seed;

  for (let index = nextItems.length - 1; index > 0; index -= 1) {
    value = (value * 9301 + 49297) % 233280;
    const swapIndex = value % (index + 1);
    [nextItems[index], nextItems[swapIndex]] = [nextItems[swapIndex], nextItems[index]];
  }

  return nextItems;
}
