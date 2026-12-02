// <hp-room-page>: the page grid of a room view (spec 40, ticket C12): the room's items in the saved order and sizes, with no subject headings, once an admin has arranged the room; and the grid edit mode works on, from the room's default items.
// Pattern: a `BodyPage` (body-page.ts) on page `room:<area_id>`, slotted into `<hp-room-pane>` (`grid`), which draws the header, the readings and, while this page says `sections`, the subjects under their headings as ADR 0039 has it. The default items are
// `roomDefaults`: the descriptors' `room.items` in registry order, and one block `card:part.<subject>` for a subject that lists none; saved under `layouts["room:<area_id>"]` (ADR 0046).
// The library lists the room's own items first, under the room's name: what its subjects list for it, and every item of the library whose kind says it sits in this area.
// Must not: draw the room's header (it is not an item and does not move), know a subject (the descriptors and the registry do), read an entity, or word anything the catalog does not.
import type {Item, LayoutClass, PageId} from '../core/layout.ts';
import type {FeatureEnv, ItemGroup} from '../ui/feature.ts';
import {BodyPage} from './body-page.ts';
import {libraryKinds} from './items.ts';
import type {LibraryGroup} from './library.ts';
import {roomDefaults} from './page-layout.ts';
import {leadWithRoom, roomItemKeys, roomUnitsOf} from './room-parts.ts';

/** The library's groups whose items a room claims by their area: the devices, the cameras and the rooms' own. */
const IN_ROOM_GROUPS: readonly ItemGroup[] = ['devices', 'cameras', 'rooms'];

export class RoomPage extends BodyPage {
  static override properties = {
    areaId: {},
  };
  /** The area of the room shown, set by the shell: the page's key is `room:<area_id>`. */
  declare areaId: string;

  constructor() {
    super();
    this.areaId = '';
  }

  protected get page(): PageId {
    return `room:${this.areaId}`;
  }

  protected get gridId(): string {
    return 'hroom';
  }

  protected compose(env: FeatureEnv, cls: LayoutClass): Item[] {
    return roomDefaults(env, this.areaId, cls);
  }

  protected override composeUnits(env: FeatureEnv, cls: LayoutClass): string[][] {
    return roomUnitsOf(env.features, env, this.areaId, cls);
  }

  /** The library of this room: its own items first, under its name (`leadWithRoom`), then everything else. */
  override libraryGroups(): LibraryGroup[] {
    const {env} = this;
    if (!env) return [];
    const cls = this.layoutClass;
    const name = env.rooms.find(room => room.areaId === this.areaId)?.name ?? this.areaId;
    // what the subjects draw in the room, then whatever else the library has that sits in it (a lock, a camera, a sensor)
    // (a sensor is the room's when the config pins it there, which its subject lists above; the others stay in the folded Sensors group)
    const inArea = libraryKinds(env, cls)
      .filter(kind => IN_ROOM_GROUPS.includes(kind.group))
      .flatMap(kind => kind.keys.filter(key => kind.area?.(key) === this.areaId));
    const own = [...new Set([...roomItemKeys(env.features, env, this.areaId, cls), ...inArea])];
    return leadWithRoom(super.libraryGroups(), own, name);
  }
}

if (!customElements.get('hp-room-page')) customElements.define('hp-room-page', RoomPage);

declare global {
  interface HTMLElementTagNameMap {
    'hp-room-page': RoomPage;
  }
}
