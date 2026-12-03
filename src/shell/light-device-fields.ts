// The custom fields of House settings' Lights and Devices sections (spec 42, Install 12): for a field the descriptors give to the shell's own element, that element, slotted at the field's path and
// handed what it shows: the areas that have lights, the Adaptive Lighting switches, the light links worded, and the entities the device tiles choose among with the count of a glob.
// Pattern: a factory method over a table of the elements by name (Gamma et al., Design Patterns), the humble side of a seam whose rules are the providers' (`litAreas`, `splitChoices`, `alSwitches`,
// `deviceCandidates`, `matchCount`) and the kit's `pickerOptions`; House settings asks it for each custom field and draws its own line for one it does not know.
// Must not: keep a value, change the draft (each element says its change up as `field-change`), decide which entity is Adaptive Lighting's or which counts as a device (the providers do), or import a feature.
import {html, type TemplateResult} from 'lit';
import type {FieldModel} from '../core/config-fields.ts';
import {isRecord} from '../core/config.ts';
import type {PanelStore} from '../core/store.ts';
import {registriesOf} from '../core/registry.ts';
import {alSwitches} from '../providers/adaptive-lighting.ts';
import {deviceCandidates, matchCount} from '../providers/entity-kinds.ts';
import {litAreas, splitChoices} from '../providers/light-areas.ts';
import {pickerOptions} from '../ui/picker-options.ts';
import './adaptive-lighting-field.ts'; // defines <hp-adaptive-lighting-field>
import './device-list-field.ts'; // defines <hp-device-list-field>
import type {LinkRow} from './light-links-field.ts';
import './light-links-field.ts'; // defines <hp-light-links-field>
import './split-areas-field.ts'; // defines <hp-split-areas-field>

/** What the fields read of the store: the house, its names, the words and the config in force (whose claims say what the device tiles leave to other subjects). */
export type FieldStore = Pick<PanelStore, 'hass' | 'names' | 't' | 'config'>;

/** A list as the config reads it: a lone value stands for a list of one, and nothing for an empty list. */
const asList = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const texts = (v: unknown): string[] => asList(v).filter((e): e is string => typeof e === 'string');

/** The light links as the field shows them: a pair by its names, and the switch that links it or that it always is. A link that is not a pair is left out (the config card names it). */
function linkRows(value: unknown, {names, t}: FieldStore): LinkRow[] {
  return asList(value).flatMap(link => {
    const block = Array.isArray(link) ? {lights: link} : isRecord(link) ? link : {};
    const lights = texts(block.lights);
    if (lights.length !== 2) return [];
    const sw = typeof block.switch === 'string' && block.switch ? block.switch : null;
    return [
      {
        pair: t('houseSettings.light_links.pair', {first: names.name(lights[0]), second: names.name(lights[1])}),
        line: sw ? t('houseSettings.light_links.by', {name: names.name(sw)}) : t('houseSettings.light_links.always'),
      },
    ];
  });
}

/** The element that edits a custom field of Lights or Devices, slotted at its path; null for a field this module does not draw. */
export function lightDeviceField(f: FieldModel, store: FieldStore, readonly: boolean): TemplateResult | null {
  if (f.field.kind !== 'custom') return null;
  const {hass, names, t, config} = store;
  const states = hass?.states ?? {};
  const registries = hass ? registriesOf(hass) : {};
  const problems = f.problems.map(p => p.text);
  switch (f.field.element) {
    case 'hp-split-areas-field':
      return html`<hp-split-areas-field
        slot=${f.path}
        .choices=${splitChoices(states, registries, names, texts(f.value))}
        .label=${f.label}
        .help=${f.help}
        .problems=${problems}
        .unlit=${t('houseSettings.split_light_areas.unlit')}
        .empty=${t('houseSettings.split_light_areas.empty')}
        .disabled=${readonly}
      ></hp-split-areas-field>`;
    case 'hp-adaptive-lighting-field': {
      const al = new Set(alSwitches(states));
      return html`<hp-adaptive-lighting-field
        slot=${f.path}
        .value=${isRecord(f.value) ? f.value : {}}
        .areas=${litAreas(states, registries, names)}
        .switches=${pickerOptions(states, registries, names, {domains: ['switch']}).filter(o => al.has(o.id))}
        .label=${f.label}
        .help=${f.help}
        .problems=${problems}
        .words=${{
          area: t('houseSettings.adaptive_lighting_areas.area'),
          switch: t('houseSettings.adaptive_lighting_areas.switch'),
          add: t('houseSettings.adaptive_lighting_areas.add'),
          none: t('houseSettings.adaptive_lighting_areas.none'),
          remove: (area: string) => t('houseSettings.adaptive_lighting_areas.remove', {area}),
        }}
        .disabled=${readonly}
      ></hp-adaptive-lighting-field>`;
    }
    case 'hp-light-links-field':
      return html`<hp-light-links-field
        slot=${f.path}
        .rows=${linkRows(f.value, store)}
        .label=${f.label}
        .help=${f.help}
        .where=${t('houseSettings.light_links.where')}
        .empty=${t('houseSettings.light_links.none')}
        .problems=${problems}
      ></hp-light-links-field>`;
    case 'hp-device-list-field': {
      const candidates = deviceCandidates(states, registries, config);
      const counted = new Set(candidates);
      return html`<hp-device-list-field
        slot=${f.path}
        .path=${f.path}
        .value=${f.value}
        .options=${pickerOptions(states, registries, names, {domains: []}).filter(o => counted.has(o.id))}
        .count=${(pattern: string) => matchCount(pattern, candidates)}
        .globs=${f.path === 'devices.hide'}
        .label=${f.label}
        .help=${f.help}
        .problems=${problems}
        .words=${{
          pick: t('houseSettings.devices.pick'),
          globLabel: t('houseSettings.devices.glob.label'),
          globHelp: t('houseSettings.devices.glob.help'),
          globAdd: t('houseSettings.devices.glob.add'),
          matches: (count: number) => t('houseSettings.devices.matches', {count}),
        }}
        .disabled=${readonly}
      ></hp-device-list-field>`;
    }
    default:
      return null;
  }
}
