// carBar, carLayout and the item keys: what Car is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the car and the charger of the house.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate's `dashboard.ts` set: `carBar(inputs, deps): HeaderBarView`, `carLayout(inputs): LayoutItem[]` and the keys
// the item kinds (`kinds.ts`) are named by, every word through `deps.t`. The page is the car (`l`), the charger, the lock, the charging switch, the map, the tires, the departure, the odometer and the charging history; a house with no FordPass
// car has none of them, and an item whose devices the house lacks (no Wallbox, no departure switch, no tire readings, no coordinates) is left out, so the page has no empty tile.
// Must not: import Lit or the DOM, read an entity (`readCarFeature` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {CarFeatureInputs} from './inputs.ts';
import {whereOf} from './model.ts';

/** The parts of the page, in the order the default layout draws them: each is the key `car:<part>`. */
export const PARTS = [
  'hero',
  'charger',
  'lock',
  'charging',
  'map',
  'tires',
  'departure',
  'odometer',
  'history',
] as const;
export type CarPart = (typeof PARTS)[number];

export const CAR_PREFIX = 'car:';

/** The key of a part of the page. */
export const partKey = (part: CarPart): string => `${CAR_PREFIX}${part}`;

/** The part a key names, or undefined for a key that names none. */
export const partOf = (key: string): CarPart | undefined => PARTS.find(part => partKey(part) === key);

/** What the bar's chips are worded with. */
export interface CarBarDeps {
  t: Translate;
  fmt: Formatters;
}

/**
 * The bar of the page: the Car badge and name (the car's own name under it when the house gave one) and the chips "Parked at home", "Locked" and "checked 1:50 pm", each left out
 * while the car says nothing for it. The car has no range choice: a sheet's history takes its own tabs.
 */
export function carBar({car}: CarFeatureInputs, {t, fmt}: CarBarDeps): HeaderBarView {
  const where = car ? whereOf(car, t) : '';
  const chips: Chip[] = !car
    ? []
    : [
        ...(where ? [{icon: 'car' as const, text: where}] : []),
        ...(car.locked === null
          ? []
          : [
              {
                icon: car.locked ? ('lock' as const) : ('unlock' as const),
                text: t(car.locked ? 'car.chip.locked' : 'car.chip.unlocked'),
              },
            ]),
        ...(car.lastRefresh === null
          ? []
          : [{icon: 'clock' as const, text: t('car.chip.checked', {time: fmt.time(car.lastRefresh)})}]),
      ];
  return {
    icon: 'car',
    color: 'var(--c-ev)',
    heading: t('car.title'),
    ...(car?.name ? {sub: car.name} : {}),
    chips,
  };
}

/** Whether the house has what each part shows: the car for the hero, the history and the odometer's reading, the Wallbox's entities, the door lock, the departure switch, the tires' readings and the tracker's coordinates for the map. */
export function hasPart(part: CarPart, {car, charger}: CarFeatureInputs): boolean {
  if (!car) return false;
  switch (part) {
    case 'hero':
    case 'history':
      return true;
    case 'charger':
      return charger.amps.id !== null || charger.lock.id !== null;
    case 'lock':
      return car.lockAvailable;
    case 'charging':
      return charger.pause.id !== null;
    case 'tires':
      return Object.values(car.tires).some(tire => tire.psi !== null || tire.state !== null);
    case 'departure':
      return car.departureAvailable || car.schedule !== null;
    case 'odometer':
      return car.odometer !== null;
    case 'map':
      return car.position !== null;
  }
}

const SIZES: Record<CarPart, Size> = {
  hero: 'l',
  charger: 'w',
  lock: 's',
  charging: 's',
  map: 'w',
  tires: 'w',
  departure: 's',
  odometer: 's',
  history: 'w',
};

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): the car (`l`), the charger (`w`), the lock and the charging switch (`s`), where the car is parked on a map (`w`), the tires (`w`),
 * the departure and the odometer (`s`) and the charging history (`w`). The odometer comes before the history so that the tires, the departure and the odometer fill a row of four columns and no cell is left empty; a part the house
 * has no devices for is left out, and a house with no car has none.
 */
export function carLayout(inputs: CarFeatureInputs): Item[] {
  return PARTS.filter(part => hasPart(part, inputs)).map(part => ({key: partKey(part), size: SIZES[part]}));
}
