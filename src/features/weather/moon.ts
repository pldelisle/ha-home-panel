// The moon: its phase at an instant (the mean synodic month), the drawing of its lit part, the month's calendar of phases, and its position (the rise, the set and the distance).
// Pattern: pure functions over numbers (Bernhardt, functional core). The phase is the mean-lunation method of Meeus, Astronomical Algorithms, chapter 49, to the day's accuracy a card says it with: a reference new moon and the length of a lunation give
// the moon's age, its lit fraction and the days to the next full and new moon. The position is the principal terms of Meeus' chapter 47 (the longitude, the latitude and the distance, accurate to a few hundredths of a degree and a hundred kilometres),
// turned into a height above a place's horizon; `moonTimes` finds where that height crosses the horizon (a scan and a bisection), so the rise and the set are good to a couple of minutes and need no sensor and no service.
// Must not: read the clock (the caller hands the instant), import Lit or the DOM, word a string (the model names the phase through `t`), or claim more than it has: the phase's day is the mean month's (the real month varies by about half a day), and the lit part
// is not the true elongation's.
import {DAY_MS} from '../../core/figures.ts';

/** A new moon of the mean lunation (6 January 2000, 18:14 UTC), the age's origin. */
const REFERENCE_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
/** The mean length of a lunation, in days. */
export const SYNODIC_DAYS = 29.530588853;

/** The eight phases a card words, in the order the moon passes them from new. */
export const PHASES = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
] as const;
export type Phase = (typeof PHASES)[number];

export interface MoonPhase {
  phase: Phase;
  /** The moon's age in days since the new moon, from 0 up to a lunation. */
  age: number;
  /** The lit part of the disc, 0 to 1. */
  illumination: number;
  /** Whole days until the next full moon and the next new moon (0 is today). */
  daysToFull: number;
  daysToNew: number;
}

const wrap = (days: number): number => ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
/** Whole days to an event `days` ahead: one that passed less than half a day ago (29.5 days ahead and more) is today's, not 30 days away. */
const daysTo = (days: number): number => (days > SYNODIC_DAYS - 0.5 ? 0 : Math.round(days));

/** The moon at `at`, in milliseconds. */
export function moonPhase(at: number): MoonPhase {
  const age = wrap((at - REFERENCE_NEW_MOON) / DAY_MS);
  const fraction = age / SYNODIC_DAYS;
  // each phase is the eighth of the lunation centred on its own point: the new moon is the first and last eighth's edges
  const phase = PHASES[Math.floor((fraction * 8 + 0.5) % 8)];
  return {
    phase,
    age,
    illumination: (1 - Math.cos(2 * Math.PI * fraction)) / 2,
    daysToFull: daysTo(wrap(SYNODIC_DAYS / 2 - age)),
    daysToNew: daysTo(wrap(SYNODIC_DAYS - age)),
  };
}

/**
 * The path of the lit part of the disc, in a box of `2 * r` centred on (r, r): the limb on the lit side is a half circle, the terminator an
 * half ellipse as wide as the moon is not full. A waxing moon is lit on the right (the northern hemisphere's), a waning one on the left.
 */
export function litPath(age: number, r: number): string {
  const fraction = age / SYNODIC_DAYS;
  const waxing = fraction < 0.5;
  // the terminator's half-width, from +r (new: no light) through 0 (quarter) to -r (full: all of it)
  const k = r * Math.cos(2 * Math.PI * fraction);
  const limb = waxing ? 1 : 0;
  // from the top to the bottom along the lit limb, then back along the terminator
  const back = (k >= 0 ? waxing : !waxing) ? 0 : 1;
  return `M${r} 0A${r} ${r} 0 0 ${limb} ${r} ${2 * r}A${Math.abs(k).toFixed(2)} ${r} 0 0 ${back} ${r} 0Z`;
}

/** A month's days, each with the moon of its noon: for the calendar's icons. */
export interface MoonDay {
  /** The day of the month, 1 to 31. */
  day: number;
  /** `YYYY-MM-DD`. */
  key: string;
  phase: Phase;
  /** The moon's age at noon of that day, for the drawing. */
  age: number;
  illumination: number;
}

/** The days a `YYYY-MM` month has and the weekday of its first day (0 is Sunday). */
export const monthShape = (month: string): {days: number; firstWeekday: number} => {
  const [year, number] = month.split('-').map(Number);
  return {
    days: new Date(Date.UTC(year, number, 0)).getUTCDate(),
    firstWeekday: new Date(Date.UTC(year, number - 1, 1)).getUTCDay(),
  };
};

/** The month before or after `YYYY-MM`. */
export const shiftMonth = (month: string, by: number): string => {
  const [year, number] = month.split('-').map(Number);
  const moved = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${moved.getUTCFullYear()}-${String(moved.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** The moon of each day of a `YYYY-MM` month at its noon (UTC: a day's phase to the day's accuracy does not depend on the zone). */
export function moonMonth(month: string): MoonDay[] {
  const {days} = monthShape(month);
  return Array.from({length: days}, (_, index) => {
    const day = index + 1;
    const key = `${month}-${String(day).padStart(2, '0')}`;
    const {phase, age, illumination} = moonNow(Date.parse(`${key}T12:00:00Z`));
    return {day, key, phase, age, illumination};
  });
}

// ---------- where the moon is ----------

const RAD = Math.PI / 180;
const J1970 = 2440587.5;
const J2000 = 2451545;

/** One term of Meeus' table 47.A: the multiples of D (the elongation), M (the sun's anomaly), M' (the moon's) and F (the latitude argument), the longitude's coefficient (1e-6 degree) and the distance's (1e-3 km). */
type Term = readonly [d: number, m: number, mm: number, f: number, longitude: number, distance: number];
const LONGITUDE_DISTANCE: readonly Term[] = [
  [0, 0, 1, 0, 6288774, -20905355],
  [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888],
  [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782],
  [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831],
];
/** The same for the latitude (1e-6 degree). */
const LATITUDE: readonly (readonly [d: number, m: number, mm: number, f: number, latitude: number])[] = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
];

/** The moon's apparent place: ecliptic longitude and latitude in degrees, and its distance from the earth's centre in kilometres. */
export interface MoonPosition {
  longitude: number;
  latitude: number;
  distance: number;
}

const wrapDegrees = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** The moon's ecliptic position at an instant (Meeus, chapter 47, the largest terms: a few hundredths of a degree, about a hundred kilometres). */
export function moonPosition(at: number): MoonPosition {
  const julian = at / DAY_MS + J1970;
  const T = (julian - J2000) / 36525;
  const mean = (a: number, b: number) => wrapDegrees(a + b * T) * RAD;
  const L = mean(218.3164477, 481267.88123421);
  const D = mean(297.8501921, 445267.1114034);
  const M = mean(357.5291092, 35999.0502909);
  const Mm = mean(134.9633964, 477198.8675055);
  const F = mean(93.272095, 483202.0175233);
  // the eccentricity of the earth's orbit weakens the terms in M
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const weight = (m: number) => E ** Math.abs(m);
  const A1 = (119.75 + 131.849 * T) * RAD;
  const A2 = (53.09 + 479264.29 * T) * RAD;
  const A3 = (313.45 + 481266.484 * T) * RAD;
  let sumL = 3958 * Math.sin(A1) + 1962 * Math.sin(L - F) + 318 * Math.sin(A2);
  let sumR = 0;
  for (const [d, m, mm, f, longitude, distance] of LONGITUDE_DISTANCE) {
    const w = weight(m);
    sumL += longitude * w * Math.sin(d * D + m * M + mm * Mm + f * F);
    sumR += distance * w * Math.cos(d * D + m * M + mm * Mm + f * F);
  }
  let sumB = -2235 * Math.sin(L) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F);
  sumB += 127 * Math.sin(L - Mm) - 115 * Math.sin(L + Mm);
  for (const [d, m, mm, f, latitude] of LATITUDE)
    sumB += latitude * weight(m) * Math.sin(d * D + m * M + mm * Mm + f * F);
  return {
    longitude: wrapDegrees(L / RAD + sumL / 1e6),
    latitude: sumB / 1e6,
    distance: 385000.56 + sumR / 1e3,
  };
}

/** The moon's distance from the earth's centre at an instant, in kilometres. */
export const moonDistance = (at: number): number => moonPosition(at).distance;

/** The moon's centre above the geometric horizon, in degrees, at an instant and a place (no refraction, no parallax: `HORIZON` allows for both). */
export function moonAltitude(at: number, latitude: number, longitude: number): number {
  const julian = at / DAY_MS + J1970;
  const T = (julian - J2000) / 36525;
  const moon = moonPosition(at);
  const obliquity = (23.4392911 - 0.0130042 * T) * RAD;
  const lambda = moon.longitude * RAD;
  const beta = moon.latitude * RAD;
  const rightAscension = Math.atan2(
    Math.sin(lambda) * Math.cos(obliquity) - Math.tan(beta) * Math.sin(obliquity),
    Math.cos(lambda),
  );
  const declination = Math.asin(
    Math.sin(beta) * Math.cos(obliquity) + Math.cos(beta) * Math.sin(obliquity) * Math.sin(lambda),
  );
  const siderealTime = (280.46061837 + 360.98564736629 * (julian - J2000)) * RAD + longitude * RAD;
  const hourAngle = siderealTime - rightAscension;
  const phi = latitude * RAD;
  return (
    Math.asin(Math.sin(phi) * Math.sin(declination) + Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle)) / RAD
  );
}

/** The height of the moon's centre at which its upper edge is on the horizon, for the distance it is at: its horizontal parallax less the refraction and the half of its width (Meeus, chapter 15), in degrees. */
const horizon = (distance: number): number => (0.7275 * Math.asin(6378.14 / distance)) / RAD - 0.5667;

/** The moon's rise and set inside the 24 hours from `start`, in milliseconds, or null for an event that does not fall in them (the moon rises about 50 minutes later each day, so one day in a month has no rise and one has no set). */
export interface MoonTimes {
  rise: number | null;
  set: number | null;
}

const SCAN_MS = 10 * 60e3;

/** When the moon crosses the horizon in the 24 hours from `start` (a local midnight, which the caller works out) at a place. */
export function moonTimes(start: number, latitude: number, longitude: number): MoonTimes {
  const height = (at: number) => moonAltitude(at, latitude, longitude) - horizon(moonDistance(at));
  const result: MoonTimes = {rise: null, set: null};
  let before = height(start);
  for (let at = start; at < start + DAY_MS; at += SCAN_MS) {
    const after = height(at + SCAN_MS);
    if (before < 0 !== after < 0) {
      // the crossing is in this step: halve it to the second
      let low = at;
      let high = at + SCAN_MS;
      while (high - low > 1000) {
        const middle = (low + high) / 2;
        if (height(middle) < 0 === before < 0) low = middle;
        else high = middle;
      }
      const crossing = Math.round((low + high) / 2);
      if (before < 0) result.rise ??= crossing;
      else result.set ??= crossing;
    }
    before = after;
  }
  return result;
}

// ---------- the phase from where the moon is ----------

/** The sun's ecliptic longitude in degrees at an instant (the low-precision series of the Astronomical Almanac: a hundredth of a degree). */
function sunLongitude(at: number): number {
  const d = at / DAY_MS + J1970 - J2000;
  const M = (357.528 + 0.9856003 * d) * RAD;
  return wrapDegrees(280.46 + 0.9856474 * d + 1.915 * Math.sin(M) + 0.02 * Math.sin(2 * M));
}

/** How far ahead of the sun the moon is along the ecliptic, in degrees from 0 (new) through 180 (full). */
const elongation = (at: number): number => wrapDegrees(moonPosition(at).longitude - sunLongitude(at));

/** The first instant after `at` at which the elongation is `target` degrees, from the mean month as a start and refined by the moon's real motion. */
function nextElongation(at: number, target: number): number {
  let guess = at + wrap(((target - elongation(at)) / 360) * SYNODIC_DAYS) * DAY_MS;
  for (let step = 0; step < 4; step++) {
    // the difference to the target, signed into -180..180: the moon moves about 12.2 degrees a day against the sun
    const error = ((((target - elongation(guess)) % 360) + 540) % 360) - 180;
    guess += (error / 12.19) * DAY_MS;
  }
  return guess;
}

/** The instants of the next new moon and the next full moon after `at`. */
export const nextMoons = (at: number): {full: number; new: number} => ({
  full: nextElongation(at, 180),
  new: nextElongation(at, 0),
});

/** The share of a lunation (about a day) around a new moon, a quarter and a full moon in which it keeps that name; between them it is a crescent or a gibbous moon. */
const NAMED = 1 / SYNODIC_DAYS;

/** The phase's name for a share of the lunation: the new, the quarters and the full moon last about a day each, the crescents and the gibbous moons the days between. */
const phaseAt = (fraction: number): Phase => {
  const near = (point: number) => Math.abs(fraction - point) < NAMED;
  if (near(0) || near(1)) return 'new';
  if (near(0.25)) return 'firstQuarter';
  if (near(0.5)) return 'full';
  if (near(0.75)) return 'lastQuarter';
  return fraction < 0.25
    ? 'waxingCrescent'
    : fraction < 0.5
      ? 'waxingGibbous'
      : fraction < 0.75
        ? 'waningGibbous'
        : 'waningCrescent';
};

/**
 * The phase from the moon's own place against the sun's (what the Moon card and its sheet say): the same `MoonPhase` as the mean cycle's, but
 * the age is the elongation's share of a lunation and the days to the next full and new moon are those of the real next ones, which the mean month can have a day wrong.
 */
export function moonNow(at: number): MoonPhase {
  const angle = elongation(at);
  const fraction = angle / 360;
  const {full, new: newMoon} = nextMoons(at);
  return {
    phase: phaseAt(fraction),
    age: fraction * SYNODIC_DAYS,
    illumination: (1 - Math.cos((angle * Math.PI) / 180)) / 2,
    daysToFull: daysTo((full - at) / DAY_MS),
    daysToNew: daysTo((newMoon - at) / DAY_MS),
  };
}
