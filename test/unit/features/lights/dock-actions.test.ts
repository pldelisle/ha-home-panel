// lightsDockActions: what a hold on the Lights dock button offers, from the test house and from literal lights and scenes.
import {describe, expect, test} from 'vitest';
import {DOCK_SCENES, lightsDockActions} from '../../../../src/features/lights/dock-actions.ts';
import {fakeHass, entity, type FakeHass} from '../../fake-hass.ts';
import {fullHouse, storeOf} from '../media/support.ts';

const lamp = (id: string, state: string) => entity(id, state, {friendly_name: id, supported_color_modes: ['onoff']});
const houseWith = (states: ReturnType<typeof entity>[]): FakeHass =>
  fakeHass({states: Object.fromEntries(states.map(s => [s.entity_id, s]))});
const scenes = (...ids: string[]) => ids.map(id => entity(`scene.${id}`, 'unknown', {friendly_name: id.toUpperCase()}));

describe('lightsDockActions', () => {
  test('is empty with every light off and no scene', () => {
    expect(lightsDockActions(storeOf(houseWith([lamp('light.a', 'off')])))).toEqual([]);
  });

  test('is empty before Home Assistant has answered', () => {
    expect(lightsDockActions({...storeOf(houseWith([])), hass: null})).toEqual([]);
  });

  test('offers All off first, with light.turn_off of the lit lights', () => {
    const [first] = lightsDockActions(
      storeOf(houseWith([lamp('light.a', 'on'), lamp('light.b', 'off'), lamp('light.c', 'on')])),
    );
    expect(first.id).toBe('lights.allOff');
    expect(first.label).toBe('All off');
    expect(first.icon).toBe('lpow');
    expect(first.commands).toEqual([{domain: 'light', service: 'turn_off', data: {entity_id: ['light.a', 'light.c']}}]);
  });

  test('offers no All off while every light is off, only the scenes', () => {
    const actions = lightsDockActions(storeOf(houseWith([lamp('light.a', 'off'), ...scenes('x')])));
    expect(actions.map(a => a.id)).toEqual(['scene.scene.x']);
  });

  test("lists four scenes at most, in the config's scenes: order", () => {
    const house = houseWith(scenes('a', 'b', 'c', 'd', 'e'));
    const order = ['scene.e', 'scene.d', 'scene.c', 'scene.b', 'scene.a'];
    const actions = lightsDockActions(storeOf(house, {scenes: order}));
    expect(DOCK_SCENES).toBe(4);
    expect(actions.map(a => a.id)).toEqual(order.slice(0, 4).map(id => `scene.${id}`));
    expect(actions[0]).toMatchObject({label: 'E', icon: 'house'});
    expect(actions[0].commands).toEqual([
      {
        domain: 'scene',
        service: 'turn_on',
        data: {entity_id: 'scene.e'},
        done: {key: 'media.sceneOn', values: {name: 'E'}},
      },
    ]);
  });

  test("answers the test house's All off, then its scenes alphabetically", () => {
    const actions = lightsDockActions(storeOf(fullHouse));
    expect(actions.map(a => a.id)).toEqual(['lights.allOff', 'scene.scene.dinner', 'scene.scene.movie_night']);
  });
});
