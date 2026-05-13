import React from 'react';

export default function GameOverPanel({ state, onRetry }) {
  const relicCount = state.run?.relics?.length ?? 0;
  const nodesCleared = state.run?.completedNodes?.length ?? 0;

  return (
    <div className="game-over-overlay" role="presentation">
      <section className="game-over-panel" aria-label="Run ended">
        <span>CHAIN BROKEN</span>
        <div className="game-over-stats">
          <div>
            <small>Round</small>
            <strong>{state.run?.round ?? 1}</strong>
          </div>
          <div>
            <small>Final Score</small>
            <strong>{state.score}</strong>
          </div>
          <div>
            <small>Best Streak</small>
            <strong>{state.combo?.best ?? 0}x</strong>
          </div>
          <div>
            <small>Relics</small>
            <strong>{relicCount}</strong>
          </div>
          <div>
            <small>Nodes Cleared</small>
            <strong>{nodesCleared}</strong>
          </div>
        </div>
        <button
  type="button"
  onPointerDown={(event) => {
    event.preventDefault();
    event.stopPropagation();
    onRetry();
  }}
  onClick={(event) => {
    event.preventDefault();
    event.stopPropagation();
    onRetry();
  }}
>
  Retry Run
</button>
      </section>
    </div>
  );
}
