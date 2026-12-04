// What Ask about may offer, as pure functions (spec 36, "How a feature asks"; ADR 0057): whether a surface may draw its button or answer its long press for an entity, and the event's detail for
// what the surface shows. Pattern: the functional core of a humble object (Meszaros, xUnit Test Patterns), as device-tile-view.ts is for the device tile; `<hp-ask-about>` and the press controller are its shells.
// Must not: read a context, the house or the config (the availability comes in), import the Ask feature, or know a catalog handle.
import type {AskAvailability} from './contexts.ts';
import type {AskAboutDetail, AskAboutKind, AskAboutRange} from './events.ts';

/** Whether a surface may offer Ask about for an entity: the house has Ask switched on, the surface names an entity, and the owner has not excluded it. */
export function canAskAbout(availability: AskAvailability | undefined, entity: string | null | undefined): boolean {
  return Boolean(availability?.enabled && entity && !availability.excluded.has(entity));
}

/** The event's detail for what a surface shows: the kind and the range only when the surface gives them. */
export function askAboutDetail(
  entity: string,
  name: string,
  kind?: AskAboutKind | null,
  range?: AskAboutRange | null,
): AskAboutDetail {
  return {entity, name, ...(kind ? {kind} : {}), ...(range ? {range} : {})};
}

/**
 * The style a sheet's range tabs take when an Ask about button follows them in the head: on a phone the tabs are as wide as the head (range-tabs.element.css, `--hp-range-width`), so they leave
 * the button's 44px (48px under Material) and the head's 12px gap, and the two share one row. A tablet's tabs are as wide as their words and ignore it.
 */
export const TABS_BESIDE_ASK = '--hp-range-width: calc(100% - 60px)';
