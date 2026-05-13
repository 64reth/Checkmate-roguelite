import React from 'react';

export default function ProgressTrack({ run }) {
  const track = run.track ?? [];
  const currentIndex = run.trackIndex ?? 0;
  const completed = new Set(run.completedNodes ?? []);

  return (
    <nav className="progress-rail" aria-label="Run progression">
      {track.map((node, index) => {
        const isCurrent = index === currentIndex;
        const isComplete = completed.has(node.id);

        return (
          <div
            key={node.id}
            className={[
              'rail-node-wrap',
              node.type,
              isCurrent ? 'current' : '',
              isComplete ? 'complete' : '',
              index > currentIndex && !isComplete ? 'future' : '',
            ].filter(Boolean).join(' ')}
          >
            {isCurrent && <span className="player-marker" />}
            <abbr className="rail-node" title={node.label}>
              <span>{getNodeIcon(node.type)}</span>
              <strong>{node.label}</strong>
            </abbr>
          </div>
        );
      })}
    </nav>
  );
}

function getNodeIcon(type) {
  if (type === 'shop') return '$';
  if (type === 'elite') return '!';
  if (type === 'boss') return '#';
  if (type === 'cache') return '+';
  return 'X';
}
