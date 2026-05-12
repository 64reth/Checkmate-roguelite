export function nextSeed(seed) {
  return (seed * 1103515245 + 12345) % 2147483648;
}

export function roll(seed, max = 100) {
  return nextSeed(seed) % max;
}
