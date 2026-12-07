// openingLine: the opening pill's words (spec 48): "Front door open 12 min while the heat runs", "Last door closed 3 min ago".
// Pattern: a pure function at the language seam (ADR 0013; Bernhardt, functional core) over an `OpeningFact`; the minutes are counted from `now`, which the pill passes.
// Must not: read the clock, an entity or the DOM, or word a string but through `t`.
import type {Translate} from '../../core/i18n/messages.ts';
import type {OpeningFact} from '../../providers/openings.ts';

const minutesSince = (now: number, then: number): number => Math.max(0, Math.floor((now - then) / 60_000));

/** The pill's sentence for a fact; null when there is none. */
export function openingLine(fact: OpeningFact | null, now: number, t: Translate): string | null {
  if (!fact) return null;
  if (fact.kind === 'open')
    return t('climate.opening.open', {
      name: fact.sensor.name,
      others: fact.others,
      n: minutesSince(now, fact.since),
    });
  return t('climate.opening.closed', {
    kind: fact.sensor.deviceClass === 'window' ? 'window' : 'door',
    n: minutesSince(now, fact.at),
  });
}
