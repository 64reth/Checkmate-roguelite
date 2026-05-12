export const PIECE_TYPES = {
  soldier: {
    id: 'soldier',
    name: 'Soldier',
    glyph: '',
    role: 'Reliable chain base',
  },
  scout: {
    id: 'scout',
    name: 'Scout',
    glyph: 'S',
    role: 'Can capture backward for flexible chains',
    backwardCapture: true,
  },
  lancer: {
    id: 'lancer',
    name: 'Lancer',
    glyph: 'L',
    role: 'Can vault to extended capture landings',
    vaultCapture: true,
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    glyph: 'B',
    role: 'Blocks one capture with a shield',
    startsShielded: true,
  },
  broker: {
    id: 'broker',
    name: 'Broker',
    glyph: '$',
    role: 'Captures generate extra score',
    captureScoreBonus: 25,
  },
  bomber: {
    id: 'bomber',
    name: 'Bomber',
    glyph: 'B',
    role: 'Explodes nearby enemies when captured',
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    glyph: 'P',
    role: 'Feeds extra momentum when captured',
  },
  titan: {
    id: 'titan',
    name: 'Titan',
    glyph: 'T',
    role: 'Worth bonus combo when captured',
  },
  trickster: {
    id: 'trickster',
    name: 'Trickster',
    glyph: '?',
    role: 'Shifts the formation when captured',
  },
};

export const PLAYER_ARCHETYPES = ['soldier', 'scout', 'lancer', 'bulwark', 'broker'];

export function getPieceType(type = 'soldier') {
  return PIECE_TYPES[type] ?? PIECE_TYPES.soldier;
}
