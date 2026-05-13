import React from 'react';
import { PHASES, PLAYERS } from '../game/constants.js';
import { getComboLabel } from '../game/comboSystem.js';
import { getPerkById } from '../game/perks.js';
import { getEnemyCap } from '../game/spawning.js';
import { getRelicById } from '../game/shop.js';
import { deploymentsRemaining } from '../game/army.js';
import { getCurrentNode } from '../game/progression.js';

export default function BattleHUD({ state, onRestart }) {
  const run = state.run ?? { encounter: 1, wave: 1, pressure: 1, momentum: 0, perks: [] };
  const comboLabel = getComboLabel(state.combo.current);
  const playerCount = state.pieces.filter((piece) => piece.owner === PLAYERS.player).length;
  const enemyCount = state.pieces.filter((piece) => piece.owner === PLAYERS.enemy).length;
  const enemyCap = getEnemyCap(run);
  const reserveCount = state.army?.reserve?.length ?? 0;
  const armyCap = state.army?.armyCap ?? playerCount + reserveCount;
  const perks = run.perks.map(getPerkById).filter(Boolean);
  const relics = (run.relics ?? []).map(getRelicById).filter(Boolean);
  const queuedReinforcements = run.queuedReinforcements ?? 0;
  const incomingLabel =
    queuedReinforcements > 0 ? (run.reinforcementDelay > 0 ? `${queuedReinforcements} next` : `${queuedReinforcements} ready`) : '0';
  const formationsThisWave = run.formationsThisWave ?? 3;
  const formationsSpawned = run.formationsSpawned ?? 0;
  const formationsRemaining = Math.max(0, formationsThisWave - formationsSpawned);
  const deploysLeft = deploymentsRemaining(state);
  const currentNode = getCurrentNode(run);
  const quotaProgress = Math.min(100, Math.round(((run.roundScore ?? 0) / Math.max(1, run.roundQuota ?? 1)) * 100));
  const movesLeft = run.movesLeft ?? 0;
  const moveState = movesLeft <= 2 ? 'critical' : movesLeft <= 5 ? 'warning' : 'calm';

  return (
    <aside className="hud">
      <div className="hud-topline">
        <span className={`turn-pill ${state.turn}`}>{state.turn === PLAYERS.player ? 'Player' : 'Enemy'} Turn</span>
        <button className="restart-button" onClick={onRestart}>Restart</button>
      </div>

      <div className={`moves-panel ${moveState}`}>
        <span>Moves Left</span>
        <strong>{movesLeft}</strong>
        <small>{moveState === 'critical' ? 'Critical' : moveState === 'warning' ? 'Warning' : 'Plan the chain'}</small>
      </div>

      <div className={`combo-panel intensity-${state.combo.current}`}>
        <span className="combo-label">{comboLabel}</span>
        <strong>{state.combo.current}x</strong>
        <small>
          Best streak {state.combo.best}x
          {state.combo.lastGain > 0 ? ` / +${state.combo.lastGain}` : ''}
          {state.combo.lastGain < 0 ? ` / ${state.combo.lastGain}` : ''}
        </small>
      </div>

      <div className="quota-panel">
        <span>Quota</span>
        <strong>{run.roundScore ?? 0}</strong>
        <small>Target {run.roundQuota ?? 0} / {quotaProgress}%</small>
        <i style={{ width: `${quotaProgress}%` }} />
      </div>

      <div className="stat-grid">
        <div>
          <span>Total Score</span>
          <strong>{state.score}</strong>
        </div>
        <div>
          <span>Coins</span>
          <strong>{run.coins ?? 0}</strong>
        </div>
        <div>
          <span>Round</span>
          <strong>{run.round}</strong>
        </div>
        <div>
          <span>Node</span>
          <strong>{currentNode?.label ?? 'Done'}</strong>
        </div>
        <div>
          <span>Formations</span>
          <strong>{formationsRemaining} left</strong>
        </div>
        <div>
          <span>Seed</span>
          <strong>{run.spawnSeed}</strong>
        </div>
        <div>
          <span>Opening</span>
          <strong>{run.formationName ?? 'Seeded'}</strong>
        </div>
        <div>
          <span>Survived</span>
          <strong>{state.turnsLeft}</strong>
        </div>
        <div>
          <span>Momentum</span>
          <strong>{run.momentum}</strong>
        </div>
        <div>
          <span>Deploy</span>
          <strong>{deploysLeft}</strong>
        </div>
        <div>
          <span>Threat</span>
          <strong>{run.pressure}/12</strong>
        </div>
        <div>
          <span>Incoming</span>
          <strong>{run.activeFormationId ? 'Active' : incomingLabel}</strong>
        </div>
      </div>

      <div className="army-status">
        <div className="panel-heading">
          <span>Army Status</span>
        </div>
        <div className="army-status-grid">
          <div>
            <span>Allies</span>
            <strong>{playerCount}</strong>
          </div>
          <div>
            <span>Reserve</span>
            <strong>{reserveCount}</strong>
          </div>
          <div>
            <span>Army Cap</span>
            <strong>{playerCount + reserveCount}/{armyCap}</strong>
          </div>
          <div>
            <span>Enemies</span>
            <strong>{enemyCount}/{enemyCap}</strong>
          </div>
        </div>
      </div>

      <div className="perk-rack">
        <div className="panel-heading">
          <span>Active Perks</span>
        </div>
        {perks.length > 0 ? (
          <div>
            {perks.map((perk) => (
              <abbr key={perk.id} title={perk.text}>{perk.name}</abbr>
            ))}
          </div>
        ) : (
          <p>None active</p>
        )}
      </div>

      <div className="perk-rack">
        <div className="panel-heading">
          <span>Relics</span>
        </div>
        {relics.length > 0 ? (
          <div>
            {relics.map((relic) => (
              <abbr key={relic.id} title={relic.text}>{relic.name}</abbr>
            ))}
          </div>
        ) : (
          <p>None active</p>
        )}
      </div>

      <p className={`battle-message ${state.phase !== PHASES.playing ? 'ended' : ''}`}>{state.message}</p>
    </aside>
  );
}
