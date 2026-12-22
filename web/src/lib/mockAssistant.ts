import { useEffect, useRef, useState } from 'react';

// MOCK for a screen recording: no backend calls. Any prompt "searches" for SEARCH_MS and answers
// with today's mileage for the vehicles from the demo seed (api/src/scripts/seed-demo.ts).

export const SEARCH_MS = 2500;

export const SUGGESTIONS = [
  'Koliko je kilometara prešlo svako vozilo danas?',
  'Koje vozilo je najduže stajalo na gradilištu?',
  'Ko je danas bio u Pančevu?',
];

/** The one suggestion under the map's ask bar. */
export const MAP_SUGGESTION = 'Koja vozila su danas bila na gradilištima?';

export interface MileageRow {
  plate: string;
  model: string;
  driver: string;
  km: number;
  trips: number;
}

export const MILEAGE: MileageRow[] = [
  { plate: 'BG 5678-CD', model: 'Iveco Daily', driver: 'Nikola Jovanović', km: 142.6, trips: 4 },
  {
    plate: 'BG 1234-AB',
    model: 'Mercedes Sprinter',
    driver: 'Marko Petrović',
    km: 118.3,
    trips: 5,
  },
  { plate: 'NS 345-GH', model: 'Ford Transit', driver: 'Milan Đorđević', km: 96.8, trips: 4 },
  { plate: 'BG 9012-EF', model: 'VW Caddy', driver: 'Stefan Ilić', km: 87.4, trips: 5 },
  { plate: 'BG 678-IJ', model: 'Toyota Hilux', driver: 'Ivan Stojanović', km: 64.1, trips: 3 },
];

export type AskStatus = 'searching' | 'done';

/** Fake request: `searching` for SEARCH_MS after each ask, then `done`. */
export function useMockAsk() {
  const timer = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState<AskStatus | null>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function ask(onDone?: () => void) {
    clearTimeout(timer.current);
    setStatus('searching');
    timer.current = window.setTimeout(() => {
      setStatus('done');
      onDone?.();
    }, SEARCH_MS);
  }

  function reset() {
    clearTimeout(timer.current);
    setStatus(null);
  }

  return { status, ask, reset };
}
