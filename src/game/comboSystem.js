export function createComboState() {
  return {
    current: 0,
    best: 0,
    totalCaptures: 0,
    lastBurst: null,
    lastGain: 0,
  };
}

export function registerCapture(combo, owner, amount = 1) {
  const current = combo.current + amount;

  return {
    ...combo,
    current,
    best: Math.max(combo.best, current),
    totalCaptures: combo.totalCaptures + amount,
    lastGain: amount,
    lastBurst: {
      owner,
      level: current,
      label: getComboLabel(current),
      intensity: getComboIntensity(current),
    },
  };
}

export function markStreakGain(combo, amount) {
  return {
    ...combo,
    lastGain: amount,
    lastBurst: combo.current > 0
      ? {
          owner: 'player',
          level: combo.current,
          label: getComboLabel(combo.current),
          intensity: getComboIntensity(combo.current),
        }
      : null,
  };
}

export function reduceCombo(combo, amount = 1) {
  const current = Math.max(0, combo.current - amount);
  return {
    ...combo,
    current,
    lastGain: current > 0 ? -amount : 0,
    lastBurst: current > 0
      ? {
          owner: 'enemy',
          level: current,
          label: getComboLabel(current),
          intensity: getComboIntensity(current),
        }
      : null,
  };
}

export function resetCombo(combo) {
  return {
    ...combo,
    current: 0,
    lastGain: 0,
    lastBurst: null,
  };
}

export function getComboLabel(level) {
  if (level >= 8) return 'Insane Streak';
  if (level >= 5) return 'Runaway Streak';
  if (level === 4) return 'Quad Crush';
  if (level === 3) return 'Triple Break';
  if (level === 2) return 'Double Snap';
  if (level === 1) return 'Capture';
  return 'Streak Ready';
}

export function getComboIntensity(level) {
  return Math.min(5, level);
}

// Extension point: future perks can transform combo rewards without touching board rules.
export function getComboScore(level) {
  return level * level * 10;
}
