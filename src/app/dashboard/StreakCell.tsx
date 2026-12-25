'use client';

import { useState } from 'react';

/** Days in a row; a press shows the best streak so far. */
export default function StreakCell({ now, best }: { now: number; best: number }) {
  const [showBest, setShowBest] = useState(false);
  return (
    <button type="button" onClick={() => setShowBest(!showBest)} title={`Best streak: ${best} ${best === 1 ? 'day' : 'days'}`}>
      <b>{showBest ? best : now}</b> {showBest ? 'best streak' : 'day streak'}
    </button>
  );
}
