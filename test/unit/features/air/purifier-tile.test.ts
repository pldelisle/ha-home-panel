// purifierTileModel: what a purifier's room says to `<hp-device-tile>` (ADR 0044): the room's name, its level as the large word, what is high as the kind line,
// the air tone while the fan runs and the warning's or the alarm's when the air needs a look. Table tests over the test house and literal rooms, no DOM.
import {describe, expect, test} from 'vitest';
import {readAir} from '../../../../src/features/air/inputs.ts';
import {airModel, type RoomDetail} from '../../../../src/features/air/model.ts';
import {purifierTileModel} from '../../../../src/features/air/purifier-tile.ts';
import {tileView} from '../../../../src/ui/device-tile-view.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import {depsOf, fullHouse, readingOf} from '../media/support.ts';

const {t} = createMessages({language: 'en', tag: 'en-CA'});

const office = (): RoomDetail => {
  const {states, registries, names, store} = readingOf(fullHouse);
  const {fmt} = depsOf(fullHouse, 'en');
  const inputs = readAir(states, registries, names, store.config);
  const [room] = airModel(inputs, {now: 0, t, fmt, overlay: <T>(_key: string, current: T) => current}).detail.rooms;
  if (!room) throw new Error('no purifier in the test house');
  return room;
};
const literal = (over: Partial<RoomDetail>): RoomDetail => ({...office(), ...over});

describe('a purifier’s tile', () => {
  test('the test house’s office: a moderate room whose fan runs wears the warning’s wash, with its reason as the kind line, and is no alarm', () => {
    expect(purifierTileModel(office())).toEqual({
      kind: 'PM2.5 moderate · 21.4°',
      name: 'Office',
      state: 'Moderate',
      tone: 'warn',
      active: true,
      attention: false,
      object: 'purifier',
      icon: 'aq',
    });
  });

  test('good air with the fan running wears the air tone’s wash; with the fan off it is at rest', () => {
    const good = literal({tone: 0, state: 'Good', headline: 'Clean air · 21.4°'});
    const running = purifierTileModel({...good, fanOn: true});
    expect(running).toMatchObject({tone: 'air', active: true, attention: false});
    expect(tileView(running, t).wash).toEqual({shape: 'diagonal'});
    const idle = purifierTileModel({...good, fanOn: false});
    expect(idle).toMatchObject({tone: 'air', active: false, attention: false});
    expect(tileView(idle, t).wash).toEqual({shape: 'none'});
  });

  test('moderate air with the fan off keeps the warning’s tone but is at rest: Material’s error container is for poor air only', () => {
    const moderate = literal({tone: 1, state: 'Moderate', fanOn: false});
    expect(purifierTileModel(moderate)).toMatchObject({tone: 'warn', active: false, attention: false});
    expect(tileView(purifierTileModel(moderate), t).wash).toEqual({shape: 'none'});
  });

  test('poor air is the alarm’s tone, and it needs a look whether or not the fan runs', () => {
    const poor = literal({tone: 2, state: 'Poor', fanOn: false});
    const view = tileView(purifierTileModel(poor), t);
    expect([view.tone, view.lit, view.state]).toEqual(['bad', true, 'Poor']);
  });

  test('a room that reads nothing says so in its state, and does not ask for a look', () => {
    expect(purifierTileModel(literal({tone: 0, state: '–', headline: 'No readings', fanOn: false}))).toMatchObject({
      state: '–',
      kind: 'No readings',
      attention: false,
      active: false,
    });
  });

  test('the purifier’s tile is no button: nothing opens from its head', () => {
    expect(tileView(purifierTileModel(office()), t)).toMatchObject({tappable: false, slidable: false});
  });
});
