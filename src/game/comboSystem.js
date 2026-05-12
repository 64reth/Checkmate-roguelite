export function createComboState() {
  return {
    current: 0,
    best: 0,
    totalCaptures: 0,
    lastBurst: null,
  };
}

export function registerCapture(combo, owner, amount = 1) {
  const current = combo.current + amount;

  return {
    ...combo,
    current,
    best: Math.max(combo.best, current),
    totalCaptures: combo.totalCaptures + amount,
    lastBurst: {
      owner,
      level: current,
      label: getComboLabel(current),
      intensity: getComboIntensity(current),
    },
  };
}

export function resetCombo(combo) {
  return {
    ...combo,
    current: 0,
    lastBurst: null,
  };
}

export function getComboLabel(level) {
  if (level >= 5) return 'Runaway Chain';
  if (level === 4) return 'Quad Crush';
  if (level === 3) return 'Triple Break';
  if (level === 2) return 'Double Snap';
  if (level === 1) return 'Capture';
  return 'Ready';
}

export function getComboIntensity(level) {
  return Math.min(5, level);
}

// Extension point: future perks can transform combo rewards without touching board rules.
export function getComboScore(level) {
  return level * level * 10;
}
