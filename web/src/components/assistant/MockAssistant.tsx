import { MapPin } from 'lucide-react';
import type { CSSProperties } from 'react';
import { MILEAGE, type MileageRow } from '../../lib/mockAssistant';
import { formatKm } from '../../lib/time';
import { cn, initials, plateClass } from '../../lib/ui';
import { Stat } from '../ui';

// MOCK for a screen recording, see lib/mockAssistant.ts.

/** Radar sweep around a bobbing pin, with a soft ping, while the "search" runs. */
export function Searching({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-3 animate-rise-in', className)} role="status">
      <span className="relative grid size-10 shrink-0 place-items-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-primary/15" />
        <span
          className="absolute inset-0 animate-sweep rounded-full"
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg, transparent 200deg, var(--color-primary) 360deg)',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
          }}
        />
        <span className="relative grid size-7 place-items-center rounded-full bg-primary-soft text-primary">
          <MapPin size={16} strokeWidth={2.4} className="animate-pin-bob" />
        </span>
      </span>
      <span className="text-[0.95rem] font-medium">
        Tragam
        {[0, 1, 2].map((i) => (
          <span key={i} className="animate-dot-blink" style={{ animationDelay: `${i * 0.18}s` }}>
            .
          </span>
        ))}
      </span>
    </div>
  );
}

/**
 * Today's mileage per vehicle. With `onPick`, rows whose plate `canPick` accepts are buttons
 * (the map uses this to select the vehicle).
 */
export function MileageAnswer({
  onPick,
  canPick,
  bordered = true,
}: {
  onPick?: (row: MileageRow) => void;
  canPick?: (row: MileageRow) => boolean;
  /** False inside a panel that already has its own frame. */
  bordered?: boolean;
}) {
  const total = MILEAGE.reduce((sum, v) => sum + v.km, 0);
  const max = Math.max(...MILEAGE.map((v) => v.km));
  const top = MILEAGE[0]!;
  const delay = (i: number): CSSProperties => ({ animationDelay: `${i * 70}ms` });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[0.95rem] leading-relaxed animate-rise-in">
        Danas je {MILEAGE.length} vozila ukupno prešlo <strong>{formatKm(total)}</strong>. Najviše
        je vozio <strong>{top.driver}</strong> ({top.plate}), {formatKm(top.km)}.
      </p>

      <div className="grid grid-cols-3 gap-2 animate-rise-in" style={delay(1)}>
        <Stat label="Ukupno" value={formatKm(total)} />
        <Stat label="Vozila" value={MILEAGE.length} />
        <Stat label="Prosek" value={formatKm(total / MILEAGE.length)} />
      </div>

      <div
        className={cn(
          'overflow-hidden',
          bordered ? 'rounded-xl border border-border bg-surface shadow-card' : '-mx-4',
        )}
      >
        {MILEAGE.map((v, i) => {
          const pickable = !!onPick && (canPick?.(v) ?? true);
          const Row = pickable ? 'button' : 'div';
          return (
            <Row
              key={v.plate}
              {...(pickable ? { type: 'button' as const, onClick: () => onPick(v) } : {})}
              className={cn(
                'grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-border px-4 py-3 text-left last:border-b-0 animate-rise-in',
                pickable && 'hover:bg-surface-muted',
              )}
              style={delay(i + 2)}
            >
              <span className="grid size-9 place-items-center rounded-full bg-surface-muted text-[0.8rem] font-semibold text-muted">
                {initials(v.driver)}
              </span>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className={cn(plateClass, 'text-[0.9rem]')}>{v.plate}</span>
                  <span className="truncate text-[0.8rem] text-muted">
                    {v.model} · {v.driver}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full origin-left rounded-full bg-primary animate-bar-grow"
                    style={{ width: `${(v.km / max) * 100}%`, ...delay(i + 3) }}
                  />
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold">{formatKm(v.km)}</div>
                <div className="text-[0.75rem] text-muted">{v.trips} vožnje</div>
              </div>
            </Row>
          );
        })}
      </div>
    </div>
  );
}
