// glance: the Climate tile of the Home pane, the rooms' mean temperature, how many heat and what the heat pump does (spec 24, #267).
// Pattern: a pure reader over the store (a view model, Meszaros' humble object's other half); the legacy `renderHome`'s rule, deleted in #268.
// Must not: read the clock, import the DOM, Lit, the shell or another feature, or hold text the household reads (a catalog key says it).
import {temperature} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {registriesOf} from '../../core/registry.ts';
import {heatPumps, type HeatPumpInputs} from '../../providers/heat-pump.ts';
import {powerNow} from '../../providers/power.ts';
import {sum} from '../../providers/power-history.ts';
import type {GlanceStore, GlanceView} from '../../ui/glance.ts';
import {bareReading} from '../../ui/reading.ts';
import {hasClimate} from './inputs.ts';
import {runningCount} from './items.ts';
import {DETAIL_SHEET} from './sheets.ts';

/** The heat pump's actions the catalog words; another is shown as Home Assistant sends it. */
const ACTIONS = new Set(['heating', 'cooling', 'idle', 'heat', 'cool', 'auto', 'dry', 'fan']);

/** What the heat pumps do, in the tile's few words: the only one's action, or how many run, unless one is offline; `''` for a house with none. */
function pumpsLine(pumps: readonly HeatPumpInputs[], t: Translate): string {
  if (pumps.length > 1) {
    const offline = pumps.filter(pump => !pump.available).length;
    return t('climate.glance.hps', offline ? {kind: 'offline', n: offline} : {kind: 'running', n: runningCount(pumps)});
  }
  if (!pumps.length) return '';
  const [hp] = pumps;
  const action = hp.action || hp.mode;
  return t('climate.glance.hp', {
    kind: !hp.available ? 'offline' : hp.mode === 'off' ? 'off' : 'other',
    action: ACTIONS.has(action) ? t(`climate.action.${action}` as MessageKey) : action,
  });
}

/** The tile: null for a house with no thermostat and no heat pump, as the Climate tab. */
export function glance({hass, config, t, fmt}: GlanceStore): GlanceView | null {
  if (!hass || !hasClimate(hass.states, config)) return null;
  const {rooms} = powerNow(hass.states, config);
  const temps = rooms.flatMap(room => (room.temperature === null ? [] : [room.temperature]));
  const heating = t('climate.glance.heating', {n: rooms.filter(room => room.heating).length});
  const hp = pumpsLine(heatPumps(hass.states, registriesOf(hass), config), t);
  return {
    key: 'climate',
    icon: 'therm',
    color: 'var(--c-heat)',
    label: t('climate.title'),
    ...bareReading(t, temps.length ? temperature(fmt, sum(temps) / temps.length) : null),
    line: hp ? t('climate.glance.lineHp', {heating, hp}) : t('climate.glance.line', {heating}),
    go: {tab: 'climate', sheet: DETAIL_SHEET},
  };
}
