// Whether the Morning brief is due at a wake (spec 34, ADR 0062): the brief on, a tablet, the morning's hours, not yet shown on this device today, and a house with enough to say.
// Pattern: a pure decision, functional core (Bernhardt, "Boundaries"): the shell asks it on the idle timer's touch wake and acts on the answer; it sits in the entry bundle, so the decision
// needs none of the brief's lazy chunk.
// Must not: read the clock, the settings, the states or the DOM (every input is passed in), import the brief's feature, or open anything.

/** The morning, in the house's decimal hours: from 5:00 to noon, the hours the greeting calls morning. */
export const BRIEF_HOURS = [5, 12] as const;

/** A house with fewer of the brief's subjects than this is not interrupted for so little. */
export const BRIEF_MIN_SUBJECTS = 2;

export interface BriefDueInputs {
  /** The config's `morning_brief.enabled`. */
  enabled: boolean;
  /** The screen is a phone's, which has no idle clock and is opened many times a morning. */
  compact: boolean;
  /** The house's decimal hour at the wake. */
  hour: number;
  /** The house's ISO day at the wake. */
  today: string;
  /** The day this device last showed the brief; null when it never has. */
  shownDay: string | null;
  /** How many of the brief's subjects the house has (`briefSubjects`). */
  subjects: number;
}

/** Enabled, a tablet, 5 <= hour < 12, not yet shown today, and the house has at least two of the brief's subjects. */
export function briefDue({enabled, compact, hour, today, shownDay, subjects}: BriefDueInputs): boolean {
  return (
    enabled &&
    !compact &&
    hour >= BRIEF_HOURS[0] &&
    hour < BRIEF_HOURS[1] &&
    shownDay !== today &&
    subjects >= BRIEF_MIN_SUBJECTS
  );
}

/** How many of today's weather, the temperatures and the car the house has: what the due check knows before the brief's chunk is there. */
export function briefSubjects(reads: {forecastToday: boolean; temperatures: boolean; car: boolean}): number {
  return [reads.forecastToday, reads.temperatures, reads.car].filter(Boolean).length;
}
