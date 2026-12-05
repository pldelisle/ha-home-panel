// The Morning brief's test house: the full test house read by `readBrief` at 7:00 on its day (its clock is 14:00 in Toronto), and the deps in both languages.
import {registriesOf} from '../../../../src/core/registry.ts';
import {HOUR_MS, MINUTE_MS} from '../../../../src/core/figures.ts';
import {readBrief, type BriefInputs} from '../../../../src/features/brief/inputs.ts';
import type {BriefDeps} from '../../../../src/features/brief/today.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, NOW, storeOf} from '../media/support.ts';

export const store = storeOf(fullHouse, FULL_CFG);
export const french = storeOf({...fullHouse, locale: {...fullHouse.locale, language: 'fr'}}, FULL_CFG);
export const deps: BriefDeps = {t: store.t, fmt: store.fmt};
export const frDeps: BriefDeps = {t: french.t, fmt: french.fmt};

/** The instant at `h`:`m` on the test house's day, in Toronto (NOW is 14:00). */
export const at = (h: number, m = 0) => NOW + (h - 14) * HOUR_MS + m * MINUTE_MS;

/** 7:00 on the test house's day: the wake every case reads at. */
export const WAKE = at(7);

export const house: BriefInputs = readBrief(fullHouse.states, registriesOf(fullHouse), store.config, store.names, {
  now: WAKE,
  fmt: store.fmt,
  location: fullHouse.config,
  forecast: [],
});
