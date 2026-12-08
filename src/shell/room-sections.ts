// The room view's category headings (ADR 0075): which category each item of a room is (its Lights, its Media, its Climate, a subject's block), and where a heading row goes among the items as they are laid out.
// Pattern: pure functions over plain data (Bernhardt, functional core) on the descriptors' `room` parts (ADR 0039): an item listed by a subject is in the category of its `slot` (the chart is Climate's), a subject's block in its own;
// a heading goes before the first item of each run of one category, so an item an admin moved into another category's run joins it, and a category split by the arrangement is headed again where it starts over.
// Must not: touch the DOM or a global, read an entity, know what a key is drawn as, word anything the catalog does not, or mutate its arguments.
import type {FeatureDescriptor, FeatureEnv, RoomSlot} from '../ui/feature.ts';
import type {LayoutClass} from '../core/layout.ts';
import {partKey} from './room-parts.ts';
import {subjectsOf} from './room.ts';

/** A category of a room: its id (`lights`, `climate`, `part.air`), its title and the words at the end of its heading row, or none. */
export interface RoomSection {
  id: string;
  title: string;
  summary: string | null;
}

type SlotSection = 'lights' | 'media' | 'climate' | 'devices' | 'scenes' | 'sensors';

/** The categories the slots make: the temperature chart is under Climate with the thermostat. */
const SECTION_OF_SLOT: Record<RoomSlot, SlotSection> = {
  lights: 'lights',
  media: 'media',
  climate: 'climate',
  devices: 'devices',
  scenes: 'scenes',
  sensors: 'sensors',
  chart: 'climate',
};

// what a subject says at the end of a heading: its own summary, else its reading's figure
const summaryOf = (f: FeatureDescriptor, env: FeatureEnv, areaId: string, slot: RoomSlot | null): string | null => {
  const part = f.room;
  if (!part) return null;
  if (part.summary) return part.summary(env, areaId, slot);
  return part.reading?.(env, areaId)?.text ?? null;
};

/**
 * The category of each item a room's subjects have for it, by key: an item a subject lists is in its slot's category, summed up by the first subject that lists one there; a subject's block is a category of its own, titled
 * by the subject, or null when the part draws its own headings (`headed`). A key no subject has (an item an admin added from the library) has no entry: it joins the category before it.
 */
export function roomSections(
  features: readonly FeatureDescriptor[],
  env: FeatureEnv,
  areaId: string,
  cls: LayoutClass,
): Map<string, RoomSection | null> {
  const {t} = env.store;
  const sections = new Map<string, RoomSection | null>();
  const bySlot = new Map<string, RoomSection>();
  for (const f of subjectsOf(features, env, areaId)) {
    const part = f.room!;
    const items = part.items?.(env, areaId, cls);
    if (!items) {
      sections.set(
        partKey(f.key),
        part.headed ? null : {id: `part.${f.key}`, title: t(f.title), summary: summaryOf(f, env, areaId, null)},
      );
      continue;
    }
    for (const item of items) {
      if (sections.has(item.key) || !item.slot) continue;
      const id = SECTION_OF_SLOT[item.slot];
      let section = bySlot.get(id);
      if (!section) {
        section = {id, title: t(`room.section.${id}`), summary: summaryOf(f, env, areaId, item.slot)};
        bySlot.set(id, section);
      }
      sections.set(item.key, section);
    }
  }
  return sections;
}

/** A heading row of the room: its key in the grid (`heading:<id>`, then `heading:<id>#2` where the category starts over), its category, and the item it stands before. */
export interface RoomHeading {
  key: string;
  section: RoomSection;
  before: string;
}

/**
 * The heading rows among a room's items, in order: one before the first item of each run of a category. An item with no category continues the run before it; a block whose part draws its own headings ends it, so the item
 * after it is headed again.
 */
export function roomHeadings(
  keys: readonly string[],
  sections: ReadonlyMap<string, RoomSection | null>,
): RoomHeading[] {
  const headings: RoomHeading[] = [];
  const seen = new Map<string, number>();
  let current: string | null = null;
  for (const key of keys) {
    const section = sections.get(key);
    if (section === undefined) continue;
    if (section === null) {
      current = null;
      continue;
    }
    if (section.id === current) continue;
    current = section.id;
    const n = (seen.get(section.id) ?? 0) + 1;
    seen.set(section.id, n);
    headings.push({key: n === 1 ? `heading:${section.id}` : `heading:${section.id}#${n}`, section, before: key});
  }
  return headings;
}
