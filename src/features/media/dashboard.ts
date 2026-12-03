// mediaBar, mediaLayout and the item keys: what Media is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate set (`<subject>Bar(inputs, deps): HeaderBarView`, `<subject>Layout(inputs): LayoutItem[]`): inputs in, the bar's chips and the
// ordered keys of the page out, every word through `deps.t`, so the page is a table test in Node. The page is a media card for each speaker (`l` for the one playing, `w` otherwise), the television's card (`w`) and the shell's Scenes row
// (`card:scenes`, `row`, the one Home draws: a card of the item registry any page may hold, as Lights places it); a house with no speaker, no television and no scene has none of them.
// Must not: import Lit or the DOM, read an entity (`readMedia` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Item, Size} from '../../core/layout.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {HeaderBarView, RoomItem} from '../../ui/feature.ts';
import type {MediaInputs} from './inputs.ts';
import {mediaSummary, playingCount} from './model.ts';

/** The key of a speaker's card: `speaker:<entity_id>`. */
export const SPEAKER_PREFIX = 'speaker:';
/** The key of the television's card, the one item of its kind. */
export const TV_KEY = 'media:tv';
/** The shell's Scenes row, the one the Home page draws (`<hp-scene-tiles>`): Media places it and contributes no row of its own, so the library lists one Scenes card. */
export const SCENES_KEY = 'card:scenes';

/** The prefix of a room's Scenes row, `scenes.room:<area_id>`: the scenes that sit in the area, as one row (spec 44, a room's dashboard). */
export const ROOM_SCENES_PREFIX = 'scenes.room:';
export const roomScenesKey = (areaId: string): string => `${ROOM_SCENES_PREFIX}${areaId}`;
export const areaOfScenesKey = (key: string): string => key.slice(ROOM_SCENES_PREFIX.length);

export const speakerKey = (id: string): string => `${SPEAKER_PREFIX}${id}`;
export const speakerOfKey = (key: string): string => key.slice(SPEAKER_PREFIX.length);

/** What the bar's chips are worded with. */
export interface MediaBarDeps {
  t: Translate;
}

/**
 * The bar of the page: the Media badge and name, the chips "TV on" (or "TV off") and "1 playing" (or "Nothing playing"), each left out when the house has no television or no speaker, and, on a tablet, the line the old pane said under its title
 * as the bar's sub-line ("TV on · Netflix · 1 speaker playing"). A house with no player says so as a chip, so a phone, which draws no sub-line, says it too. The page has no range of its own: the history is in the sheets.
 */
export function mediaBar(inputs: MediaInputs, {t}: MediaBarDeps): HeaderBarView {
  const {tv, speakers} = inputs;
  const playing = playingCount(speakers);
  const chips: Chip[] = [
    ...(tv ? [{icon: 'tv' as const, text: t(tv.state === 'on' ? 'media.summaryTvOn' : 'media.summaryTvOff')}] : []),
    ...(speakers.length
      ? [
          {
            icon: 'spk' as const,
            text: playing > 0 ? t('media.chip.playing', {count: playing}) : t('media.nothingPlaying'),
          },
        ]
      : []),
    ...(!tv && !speakers.length ? [{icon: 'spk' as const, text: t('media.noDevices')}] : []),
  ];
  const sub = tv || speakers.length ? mediaSummary(inputs, t) : t('media.playersHint');
  return {icon: 'tv', color: 'var(--c-home)', heading: t('media.title'), sub, chips};
}

const item = (key: string, size: Size): Item => ({key, size});

/**
 * The items of a room's dashboard that are Media's (spec 44, "A room"): a card for each speaker of the area (`l` for one that plays, `w` otherwise), the television's card (`w`) when it sits there, both in the room's `media` place,
 * and the room's Scenes row (`row`, the `scenes` place) when a scene sits there. A room with none of them has none.
 */
export function mediaRoomItems({tv, speakers}: MediaInputs, areaId: string, scenes: boolean): RoomItem[] {
  return [
    ...speakers
      .filter(speaker => speaker.areaId === areaId)
      .map(speaker => ({
        ...item(speakerKey(speaker.id), speaker.state === 'playing' ? 'l' : 'w'),
        slot: 'media' as const,
      })),
    ...(tv?.areaId === areaId ? [{...item(TV_KEY, 'w'), slot: 'media' as const}] : []),
    ...(scenes ? [{...item(roomScenesKey(areaId), 'row'), slot: 'scenes' as const}] : []),
  ];
}

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): a card for each speaker, in the house's order, `l` for one that plays and `w` for one that does not;
 * the television's card (`w`) when the house has one; the shell's Scenes row (`row`) when it has a scene or a mode. A house with none of them has no item.
 */
export function mediaLayout({tv, speakers}: MediaInputs, scenes: boolean): Item[] {
  return [
    ...speakers.map(speaker => item(speakerKey(speaker.id), speaker.state === 'playing' ? 'l' : 'w')),
    ...(tv ? [item(TV_KEY, 'w')] : []),
    ...(scenes ? [item(SCENES_KEY, 'row')] : []),
  ];
}
