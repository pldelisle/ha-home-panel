// Home's status tiles (spec 33, ADR 0076): the Home sentence cut at its seams, one tile per part, for the smart stack on a tablet under glass.
// "All good. Car at 91%, doors closed, 14 lights on." becomes a Status tile ("All good."), a Car tile (91 %), a Doors tile (All closed) and a Lights tile (14 on).
// Pattern: Chain of Responsibility in its collecting form (Gamma et al., Design Patterns), as `sentence.ts`: `TILES` is the chain, each link a named pure rule
// that returns null where the house has no such subject; the Status tile is the sentence's own lead (`sentenceLead`), so the two never disagree.
// Must not: read the clock or the states (everything comes through `readLive`), import a feature (the shell turns a tile into the stack's card), or join words outside the catalog.
import {capitalise} from '../../core/figures.ts';
import {percent} from '../../core/i18n/format.ts';
import type {IconName} from '../../ui/icons.ts';
import {challengePhase, chargeEta, chargePower, phaseTime} from './activities.ts';
import type {CheckDeps, CheckItem} from './checks.ts';
import type {LiveInputs} from './inputs.ts';
import {MIN_CLAUSES_ALONE, sentenceLead} from './sentence.ts';
import {STATUS_SHEET} from './sheets.ts';

/** Where a tap on a tile leads: a tab, or a sheet by its id (the Status checks, the car's sheet), named here because a feature never imports another. */
export type TileGo = {tab: string} | {sheet: string};

/** One part of the Home sentence as a tile: its title row, a big figure when it has one, and its words. */
export interface HomeTile {
  key: 'status' | 'challenge' | 'car' | 'doors' | 'lights';
  icon: IconName;
  label: string;
  /** The icon's colour: green when all is well, amber or red as the Status checks' worst item, a subject's own colour otherwise. */
  color: string;
  /** The worst Status item's level on the Status tile; null on the others and when all is well. */
  level: CheckItem['level'] | null;
  big: {value: string; unit: string} | null;
  /** The tile's words under the figure; empty for none. */
  text: string;
  go: TileGo;
}

/** What a tile knows besides the house: the car's estimate (the live activity's). */
export interface TileContext {
  eta: number | null;
}

export interface TileRule {
  key: Exclude<HomeTile['key'], 'status'>;
  run(inputs: LiveInputs, context: TileContext, deps: CheckDeps): HomeTile | null;
}

/** A Hilo challenge in its reduction, until its end. */
const challengeTile: TileRule = {
  key: 'challenge',
  run: ({hilo: {challenge}}, _context, {t, fmt}) => {
    if (challengePhase(challenge) !== 'reduction') return null;
    const end = phaseTime(challenge?.nextEvent?.phases.reduction_end);
    if (end === null) return null;
    return {
      key: 'challenge',
      icon: 'bolt',
      label: t('home.tile.challenge'),
      color: 'var(--warn)',
      level: null,
      big: null,
      text: t('home.tile.challengeUntil', {time: fmt.time(end)}),
      go: {tab: 'energy'},
    };
  },
};

/** The car whose charge reports: its charge, and when it reaches its limit while it charges. */
const carTile: TileRule = {
  key: 'car',
  run: (inputs, {eta}, {t, fmt}) => {
    const {car} = inputs;
    if (!car?.socReporting || car.soc === null) return null;
    // charging is what Ford says, as the car's live activity and the sentence read it
    const text = !car.charging
      ? ''
      : eta === null
        ? t('home.tile.carCharging')
        : t('home.tile.carReaches', {limit: percent(fmt, car.limit || 100), time: fmt.time(eta)});
    return {
      key: 'car',
      icon: 'car',
      label: car.name || t('home.tile.car'),
      color: 'var(--c-ev)',
      level: null,
      big: {value: percent(fmt, car.soc), unit: '%'},
      text,
      go: {sheet: 'car.detail'},
    };
  },
};

/** The doors: all closed, or how many are open. */
const doorsTile: TileRule = {
  key: 'doors',
  run: ({sensors}, _context, {t, fmt}) => {
    const doors = sensors.filter(sensor => sensor.kind === 'door');
    if (!doors.length) return null;
    const open = doors.filter(door => door.on).length;
    return {
      key: 'doors',
      icon: 'door',
      label: t('home.tile.doors'),
      color: open ? 'var(--warn)' : 'var(--ok)',
      level: null,
      big: open ? {value: fmt.integer(open), unit: t('home.tile.doorsOpenUnit', {n: open})} : null,
      text: open ? '' : t('home.tile.doorsClosed'),
      go: {tab: 'cams'},
    };
  },
};

/** The lights of the Lights tab: all off, or how many are on, as the header bar's capsule counts them. */
const lightsTile: TileRule = {
  key: 'lights',
  run: ({lights}, _context, {t, fmt}) => {
    if (!lights) return null;
    return {
      key: 'lights',
      icon: 'bulb',
      label: t('home.tile.lights'),
      color: lights.on ? 'var(--m-amber)' : 'var(--fg3)',
      level: null,
      big: lights.on ? {value: fmt.integer(lights.on), unit: t('home.tile.lightsOnUnit', {n: lights.on})} : null,
      text: lights.on ? '' : t('home.tile.lightsOff'),
      go: {tab: 'lights'},
    };
  },
};

/** The chain, in the order the tiles take their turns after the Status tile: the sentence's clauses' order. */
export const TILES: readonly TileRule[] = [challengeTile, carTile, doorsTile, lightsTile];

/**
 * Home's status tiles for this house with these Status check items: the Status tile (the sentence's lead), then a tile per subject the house has.
 * None when the sentence would say nothing worth a line: nothing wrong and fewer than `MIN_CLAUSES_ALONE` subjects.
 */
export function homeTiles(inputs: LiveInputs, items: readonly CheckItem[], deps: CheckDeps): HomeTile[] {
  const context: TileContext = {eta: chargeEta(inputs, chargePower(inputs))};
  const subjects = TILES.map(rule => rule.run(inputs, context, deps)).filter(tile => tile !== null);
  if (!items.length && subjects.length < MIN_CLAUSES_ALONE) return [];
  const lead = sentenceLead(items, deps.t);
  const level = lead.item ? (items.some(item => item.level === 'crit') ? 'crit' : 'warn') : null;
  const status: HomeTile = {
    key: 'status',
    icon: level ? 'warn' : 'check',
    label: deps.t('live.status'),
    color: level === 'crit' ? 'var(--crit)' : level ? 'var(--warn)' : 'var(--ok)',
    level,
    big: null,
    text: capitalise(lead.text),
    go: {sheet: STATUS_SHEET},
  };
  return [status, ...subjects];
}
