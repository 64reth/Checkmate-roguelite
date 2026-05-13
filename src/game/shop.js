import { createReservePiece, getArmyCount } from './army.js';
import { PLAYERS } from './constants.js';
import { getPieceType } from './pieceTypes.js';

export const SHOP_INTERVAL = 3;

export const RELICS = [
  {
    id: 'crown-purse',
    name: 'Crown Purse',
    type: 'relic',
    rarity: 'common',
    price: 24,
    text: 'Kings earn +1 coin on capture.',
  },
  {
    id: 'chain-fund',
    name: 'Chain Fund',
    type: 'relic',
    rarity: 'rare',
    price: 38,
    text: 'Every 3+ capture chain gives +5 coins.',
  },
  {
    id: 'reinforced-backline',
    name: 'Reinforced Backline',
    type: 'relic',
    rarity: 'rare',
    price: 42,
    text: 'First piece lost each wave returns to reserve.',
  },
  {
    id: 'blood-interest',
    name: 'Blood Interest',
    type: 'relic',
    rarity: 'rare',
    price: 36,
    text: 'Streak rewards score +25%. Coin bonus capped at +3 per chain.',
  },
  {
    id: 'reserve-drill',
    name: 'Reserve Drill',
    type: 'relic',
    rarity: 'common',
    price: 26,
    text: 'First deployment each wave gives +2 momentum and +1 coin.',
  },
  {
    id: 'swarm-tax',
    name: 'Swarm Tax',
    type: 'relic',
    rarity: 'common',
    price: 22,
    text: 'When reinforcements enter, gain 1 coin per enemy.',
  },
  {
    id: 'sidewinder',
    name: 'Sidewinder',
    type: 'relic',
    rarity: 'rare',
    price: 40,
    text: 'Horizontal and vertical captures grant +1 streak and +1 coin.',
  },
  {
    id: 'deadman-trigger',
    name: 'Deadman Trigger',
    type: 'relic',
    rarity: 'rare',
    price: 35,
    text: 'Bombers explode when captured.',
  },
  {
    id: 'remote-detonator',
    name: 'Remote Detonator',
    type: 'relic',
    rarity: 'rare',
    price: 34,
    text: 'Detonate one bomber manually each wave. TODO: add battle UI trigger.',
  },
  {
    id: 'vertical-doctrine',
    name: 'Vertical Doctrine',
    type: 'relic',
    rarity: 'common',
    price: 24,
    text: 'Vertical captures grant +1 coin once per route.',
  },
  {
    id: 'fresh-blood',
    name: 'Fresh Blood',
    type: 'relic',
    rarity: 'rare',
    price: 40,
    text: 'Fresh deployed pieces gain +2 streak on first capture.',
  },
  {
    id: 'chain-relay',
    name: 'Chain Relay',
    type: 'relic',
    rarity: 'rare',
    price: 44,
    text: 'Deploying after a capture keeps streak alive and boosts the next fresh capture.',
  },
  {
    id: 'war-chest',
    name: 'War Chest',
    type: 'relic',
    rarity: 'common',
    price: 28,
    text: 'Deploying a reserve piece gives +2 coins once per wave.',
  },
  {
    id: 'reinforcement-doctrine',
    name: 'Reinforcement Doctrine',
    type: 'relic',
    rarity: 'rare',
    price: 48,
    text: '+1 deployment per wave.',
  },
  {
    id: 'rotating-line',
    name: 'Rotating Line',
    type: 'relic',
    rarity: 'common',
    price: 26,
    text: 'First deployed piece each wave gains shield.',
  },
  {
    id: 'crownbreaker',
    name: 'Crownbreaker',
    type: 'relic',
    rarity: 'rare',
    price: 46,
    text: 'Capturing enemy kings grants bonus score and refunds 1 deployment.',
  },
  {
    id: 'chain-reaction',
    name: 'Chain Reaction',
    type: 'relic',
    rarity: 'legendary',
    price: 68,
    text: 'Bomber explosions can trigger nearby bombers.',
  },
];

const RECRUITS = [
  { id: 'basic-piece', name: 'Basic Piece', type: 'recruit', rarity: 'common', pieceType: 'soldier', price: 12, text: 'Add a reliable chain base to reserve.' },
  { id: 'scout-recruit', name: 'Scout', type: 'recruit', rarity: 'common', pieceType: 'scout', price: 14, text: 'Backward captures create flexible routes.' },
  { id: 'lancer-recruit', name: 'Lancer', type: 'recruit', rarity: 'rare', pieceType: 'lancer', price: 18, text: 'Vault landings open longer chain angles.' },
  { id: 'broker-recruit', name: 'Broker', type: 'recruit', rarity: 'rare', pieceType: 'broker', price: 20, text: 'Captures convert pressure into score.' },
  { id: 'king-candidate', name: 'King Candidate', type: 'recruit', rarity: 'legendary', pieceType: 'soldier', king: true, price: 30, text: 'A crowned recruit ready for wild routes.' },
  { id: 'bomber-recruit', name: 'Bomber', type: 'recruit', rarity: 'rare', pieceType: 'bomber', price: 22, text: 'A volatile recruit for explosive builds.' },
];

const CONSUMABLES = [
  { id: 'rally-token', name: 'Rally Token', type: 'consumable', rarity: 'common', price: 10, text: 'Gain +2 momentum now.' },
  { id: 'signal-flare', name: 'Signal Flare', type: 'consumable', rarity: 'common', price: 12, text: 'Reduce threat and delay one incoming reinforcement.' },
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
    deploymentsUsed: 0,
    deploymentsPerWave: 1,
    warChestClaimed: false,
    chainRelayPrimed: false,
    lastActionCapture: false,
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
    message: state.message ?? 'Shop node reached. Spend coins, then push back into the quota chase.',
  };
}

export function closeShop(state) {
  return {
    ...state,
    phase: 'playing',
    run: { ...state.run, shopOffers: [] },
    message: 'Shop closed. The next node begins.',
  };
}

export function createShopOffers(run = {}, count = 5) {
  const pool = createWeightedShopPool(run);
  const seed = (run.spawnSeed ?? 17) + (run.shopCount ?? 0) * 101 + (run.coins ?? 0) * 7;
  const seen = new Set();
  return seededShuffle(pool, seed).filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).slice(0, count);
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
  let coins = comboLevel >= 5 ? 2 : 1;

  if (mover?.fresh) coins += 1;
  if (hasRelic(state.run, 'crown-purse') && mover?.king) coins += 1;
  if (hasRelic(state.run, 'sidewinder') && isOrthogonalCapture(move)) coins += 1;
  if (hasRelic(state.run, 'vertical-doctrine') && isVerticalCapture(move) && !state.run.verticalDoctrineClaimed) coins += 1;

  return coins;
}

export function getCaptureStreakBonus(state, move) {
  let bonus = hasRelic(state.run, 'sidewinder') && isOrthogonalCapture(move) ? 1 : 0;
  const mover = state.pieces.find((piece) => piece.id === move.pieceId);
  if (mover?.fresh) {
    bonus += hasRelic(state.run, 'fresh-blood') ? 2 : 1;
    if (hasRelic(state.run, 'chain-relay') && state.run.chainRelayPrimed) bonus += 2;
  }
  return bonus;
}

export function getChainCoinBonus(state, captureCount, finalStreak = state.combo?.current ?? 0) {
  let coins = 0;
  if (captureCount >= 3) coins += 6;
  else if (captureCount >= 2) coins += 2;

  if (captureCount >= 3 && hasRelic(state.run, 'chain-fund')) coins += 5;
  if (hasRelic(state.run, 'blood-interest') && finalStreak >= 3) coins += Math.min(3, Math.floor(finalStreak / 3));
  return coins;
}

export function getSurvivalCoinBonus() {
  return 3;
}

export function getReinforcementCoinReward(run, spawned) {
  return hasRelic(run, 'swarm-tax') ? spawned : 0;
}

export function applyDeploymentRelics(state) {
  const deployedPieceId = state.lastDeployedPieceId;
  if (!deployedPieceId) return state;

  const firstDeployment = !state.run.firstDeploymentThisWave;
  const reserveDrill = hasRelic(state.run, 'reserve-drill');
  const warChest = hasRelic(state.run, 'war-chest') && !state.run.warChestClaimed;
  const rotatingLine = hasRelic(state.run, 'rotating-line') && firstDeployment;
  const momentumGain = firstDeployment ? (reserveDrill ? 2 : 1) : 0;
  const coinGain = (reserveDrill && firstDeployment ? 1 : 0) + (warChest ? 2 : 0);

  return {
    ...state,
    pieces: rotatingLine
      ? state.pieces.map((piece) => (piece.id === deployedPieceId ? { ...piece, shielded: true } : piece))
      : state.pieces,
    run: {
      ...state.run,
      momentum: Math.min(20, (state.run.momentum ?? 0) + momentumGain),
      coins: (state.run.coins ?? 0) + coinGain,
      deploymentsUsed: (state.run.deploymentsUsed ?? 0) + 1,
      firstDeploymentThisWave: true,
      warChestClaimed: state.run.warChestClaimed || warChest,
    },
    lastDeployedPieceId: null,
    message: `${state.message}${momentumGain > 0 ? ` +${momentumGain} deployment momentum.` : ''}${coinGain > 0 ? ` +${coinGain} deployment coins.` : ''}`,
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

function createWeightedShopPool(run) {
  const pool = getShopPool(run).filter((item) => isRarityAvailable(item, run));
  return pool.flatMap((item) => Array.from({ length: getRarityWeight(item.rarity ?? 'common', run) }, () => item));
}

function isRarityAvailable(item, run) {
  if ((item.rarity ?? 'common') === 'legendary') return (run.wave ?? 1) >= 4 || (run.recentChain ?? 0) >= 6;
  if ((item.rarity ?? 'common') === 'rare') return (run.wave ?? 1) >= 2 || (run.recentChain ?? 0) >= 3;
  return true;
}

function getRarityWeight(rarity, run) {
  if (rarity === 'legendary') return (run.wave ?? 1) >= 6 || (run.recentChain ?? 0) >= 6 ? 1 : 0;
  if (rarity === 'rare') return (run.wave ?? 1) >= 3 ? 2 : 1;
  return 5;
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

function isOrthogonalCapture(move) {
  const [rowStep, colStep] = move.captureDirection ?? [];
  return (rowStep === 0 && Math.abs(colStep) === 1) || (colStep === 0 && Math.abs(rowStep) === 1);
}

function isVerticalCapture(move) {
  const [rowStep, colStep] = move.captureDirection ?? [];
  return Math.abs(rowStep) === 1 && colStep === 0;
}
