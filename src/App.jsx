import React, { useEffect, useMemo, useState } from 'react';
import Board from './components/Board.jsx';
import BattleHUD from './components/BattleHUD.jsx';
import PerkChoices from './components/PerkChoices.jsx';
import ReservePanel from './components/ReservePanel.jsx';
import ShopPanel from './components/ShopPanel.jsx';
import { hydrateArmy } from './game/army.js';
import {
  choosePerk,
  createInitialGameState,
  advanceChainQueue,
  advanceEnemyQueue,
  buyShopItem,
  continueFromShop,
  getDeployableCells,
  getSelectablePieceIds,
  getSelectedMoves,
  getSelectedRoutes,
  playEnemyTurn,
  playPlayerMove,
  selectReservePiece,
  selectPiece,
} from './game/gameState.js';
import { PLAYERS } from './game/constants.js';
import { getCaptureRoutes } from './game/chainResolver.js';

const RUN_STORAGE_KEY = 'checkmate-roguelite-run';
const RUN_STORAGE_VERSION = 2;

export default function App() {
  const [state, setState] = useState(() => loadRunState());
  const [hoveredPieceId, setHoveredPieceId] = useState(null);
  const selectedMoves = useMemo(() => getSelectedMoves(state), [state]);
  const selectedRoutes = useMemo(() => getSelectedRoutes(state), [state]);
  const selectablePieceIds = useMemo(() => getSelectablePieceIds(state), [state]);
  const hoverRoutes = useMemo(() => {
    if (!hoveredPieceId) return [];
    if (!selectablePieceIds.includes(hoveredPieceId)) return [];
    if (state.chainQueue || state.enemyQueue) return [];
    return getCaptureRoutes(state, hoveredPieceId);
  }, [state, hoveredPieceId, selectablePieceIds]);
  const previewRoutes = selectedRoutes.length > 0 ? selectedRoutes : hoverRoutes;
  
  const deployableCells = useMemo(() => getDeployableCells(state), [state]);

  useEffect(() => {
    window.localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify({ ...state, version: RUN_STORAGE_VERSION }));
  }, [state]);

  useEffect(() => {
    if (!state.chainQueue) return undefined;
    const stepDelay = state.lastMove?.owner === PLAYERS.player ? 230 : 120;
    const timer = window.setTimeout(() => {
      setState((current) => advanceChainQueue(current));
    }, stepDelay);

    return () => window.clearTimeout(timer);
  }, [state.chainQueue, state.eventId, state.lastMove]);

  useEffect(() => {
    if (!state.enemyQueue) return undefined;
    const stepDelay = state.lastMove?.owner === PLAYERS.enemy ? 230 : 120;
    const timer = window.setTimeout(() => {
      setState((current) => advanceEnemyQueue(current));
    }, stepDelay);

    return () => window.clearTimeout(timer);
  }, [state.enemyQueue, state.eventId, state.lastMove]);

  useEffect(() => {
    if (state.chainQueue || state.enemyQueue) return undefined;
    if (state.turn !== PLAYERS.enemy) return undefined;
    const enemyDelay = state.lastMove?.owner === PLAYERS.player && state.lastMove.type === 'capture' ? 180 : 260;
    const timer = window.setTimeout(() => {
      setState((current) => playEnemyTurn(current));
    }, enemyDelay);

    return () => window.clearTimeout(timer);
  }, [state.turn, state.eventId, state.lastMove]);

  function handlePieceClick(pieceId) {
    setState((current) => selectPiece(current, pieceId));
  }

  function handleCellClick(row, col) {
    setState((current) => playPlayerMove(current, row, col));
  }

  function handleRestart() {
    const nextState = createInitialGameState(Date.now());
    window.localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify({ ...nextState, version: RUN_STORAGE_VERSION }));
    setState(nextState);
  }

  return (
    <main className="app-shell">
      <section className="game-stage">
        <div className="title-block">
          <p>Survival Run</p>
          <h1>Chainbreak Checkers</h1>
        </div>
        <Board
          state={state}
          selectedMoves={selectedMoves}
          selectedRoutes={previewRoutes}
          deployableCells={deployableCells}
          selectablePieceIds={selectablePieceIds}
          onCellClick={handleCellClick}
          onPieceClick={handlePieceClick}
          onPieceHover={setHoveredPieceId}
          onPieceLeave={() => setHoveredPieceId(null)}
        />
        <ReservePanel state={state} onSelectReserve={(reserveId) => setState((current) => selectReservePiece(current, reserveId))} />
        <PerkChoices state={state} onChoosePerk={(perkId) => setState((current) => choosePerk(current, perkId))} />
        <ShopPanel
          state={state}
          onBuy={(itemId) => setState((current) => buyShopItem(current, itemId))}
          onContinue={() => setState((current) => continueFromShop(current))}
        />
      </section>
      <BattleHUD state={state} onRestart={handleRestart} />
    </main>
  );
}

function loadRunState() {
  try {
    const saved = window.localStorage.getItem(RUN_STORAGE_KEY);
    if (!saved) return createInitialGameState(Date.now());

    const parsed = JSON.parse(saved);
    if (parsed.version !== RUN_STORAGE_VERSION) return createInitialGameState(Date.now());
    if (!parsed?.run?.perks || !Array.isArray(parsed.pieces)) return createInitialGameState(Date.now());
    return {
      ...parsed,
      run: {
        wave: 1,
        wavesCleared: 0,
        lastRewardWave: 0,
        pressure: 1,
        momentum: 0,
        recentChain: 0,
        enemyCap: 8,
        spawnSeed: 17,
        enemiesSpawned: 0,
        lastSpawnTurn: 0,
        queuedReinforcements: 0,
        reinforcementDelay: 0,
        awaitingReinforcementWave: false,
        formationName: null,
        reinforcementPattern: null,
        perkChoices: [],
        claimedTurnRefund: false,
        firstCaptureTaken: false,
        coins: 3,
        relics: [],
        shopOffers: [],
        shopCount: 0,
        lastShopFrontline: 0,
        frontlineAdvances: 0,
        lowChainStreak: 0,
        turnsSinceTripleOpportunity: 0,
        lastChainOpportunity: 0,
        firstDeploymentThisWave: false,
        backlineSavedThisWave: false,
        ...parsed.run,
      },
      chainQueue: null,
      enemyQueue: null,
      army: hydrateArmy(parsed.army),
    };
  } catch {
    return createInitialGameState(Date.now());
  }
}
