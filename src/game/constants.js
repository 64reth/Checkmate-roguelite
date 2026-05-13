export const BOARD_SIZE = 6;

export const PLAYERS = {
  player: 'player',
  enemy: 'enemy',
};

export const PHASES = {
  playing: 'playing',
  roundClear: 'roundClear',
  reward: 'reward',
  shop: 'shop',
  won: 'won',
  lost: 'lost',
};

export const MAX_TURNS = 18;

export const PIECE_DIRECTIONS = {
  player: [
    [-1, -1],
    [-1, 1],
  ],
  enemy: [
    [1, -1],
    [1, 1],
  ],
  king: [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ],
};
