export const NODE_MODIFIERS = [
  {
    id: 'swarm-front',
    name: 'Swarm Front',
    description: 'More soldier fuel. Lower king pressure.',
    quotaMultiplier: 1.1,
    movesBonus: 1,
    formationBonus: 1,
    kingPressureBonus: -1,
  },
  {
    id: 'crown-pressure',
    name: 'Crown Pressure',
    description: 'More kings appear. Higher quota payout.',
    quotaMultiplier: 1.18,
    movesBonus: 0,
    kingPressureBonus: 2,
  },
  {
    id: 'bomber-line',
    name: 'Bomber Line',
    description: 'Bombers appear more often.',
    quotaMultiplier: 1.12,
    bomberBias: 2,
  },
  {
    id: 'rich-blood',
    name: 'Rich Blood',
    description: 'More coin rewards, but higher quota.',
    quotaMultiplier: 1.25,
    coinMultiplier: 1.25,
  },
  {
    id: 'short-fuse',
    name: 'Short Fuse',
    description: 'Bombers start unstable.',
    quotaMultiplier: 1.12,
    bomberFuseBonus: -1,
  },
  {
    id: 'clean-board',
    name: 'Clean Board',
    description: 'Fewer threats, fewer moves.',
    quotaMultiplier: 0.85,
    movesBonus: -2,
    formationBonus: -1,
  },
  {
    id: 'streak-feast',
    name: 'Streak Feast',
    description: 'Streak rewards matter more. Quota rises.',
    quotaMultiplier: 1.3,
    streakRewardBonus: 1,
  },
  {
    id: 'no-mercy',
    name: 'No Mercy',
    description: 'Fewer moves. Bigger score pressure.',
    quotaMultiplier: 1.18,
    movesBonus: -3,
  },
];

export function getNodeModifierById(id) {
  return NODE_MODIFIERS.find((modifier) => modifier.id === id) ?? null;
}

export function getNodeModifiersForNode(node, seed = 17, index = 0) {
  if (!node || node.type === 'shop' || node.type === 'cache') return [];

  if (node.type === 'boss') {
    return [
      {
        id: 'war-king',
        name: 'War King',
        description: 'Boss pressure. More kings, higher quota.',
        quotaMultiplier: 1.45,
        movesBonus: -1,
        kingPressureBonus: 3,
      },
    ];
  }

  const count = node.type === 'elite' ? 2 : 1;
  const chosen = [];
  let value = seed + index * 97 + node.id.length * 13;

  while (chosen.length < count) {
    value = (value * 9301 + 49297) % 233280;
    const modifier = NODE_MODIFIERS[value % NODE_MODIFIERS.length];
    if (!chosen.some((item) => item.id === modifier.id)) {
      chosen.push(modifier);
    }
  }

  return chosen;
}

export function getActiveNodeModifiers(run = {}) {
  return (run.activeNodeModifiers ?? []).map(getNodeModifierById).filter(Boolean);
}

export function getModifierQuotaMultiplier(modifiers = []) {
  return modifiers.reduce((total, modifier) => total * (modifier.quotaMultiplier ?? 1), 1);
}

export function getModifierMovesBonus(modifiers = []) {
  return modifiers.reduce((total, modifier) => total + (modifier.movesBonus ?? 0), 0);
}

export function getModifierFormationBonus(modifiers = []) {
  return modifiers.reduce((total, modifier) => total + (modifier.formationBonus ?? 0), 0);
}

export function getModifierCoinMultiplier(run = {}) {
  const modifiers = getActiveNodeModifiers(run);
  return modifiers.reduce((total, modifier) => total * (modifier.coinMultiplier ?? 1), 1);
}
