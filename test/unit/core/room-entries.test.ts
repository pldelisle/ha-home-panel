// The rooms option as House settings edits it (src/core/room-entries.ts, spec 42, Install 11): a room written as its thermostat alone or as a block is read as a block,
// and written back as its thermostat alone whenever it says nothing else; only the room edited is written again.
import {describe, expect, test} from 'vitest';
import {checkConfig} from '../../../src/core/config.ts';
import {
  addRoom,
  listedThermostats,
  roomBlock,
  roomEntries,
  roomEntry,
  setRoomKey,
} from '../../../src/core/room-entries.ts';

describe('reading a room', () => {
  test('a thermostat alone is the block it stands for, and a block is itself', () => {
    expect(roomBlock('climate.office')).toStrictEqual({climate: 'climate.office'});
    const block = {climate: 'climate.office', icon: 'desk'};
    expect(roomBlock(block)).toBe(block);
  });

  test('the option is a list: a lone room is a list of one, and nothing is none', () => {
    expect(roomEntries(undefined)).toStrictEqual([]);
    expect(roomEntries(null)).toStrictEqual([]);
    expect(roomEntries('climate.office')).toStrictEqual(['climate.office']);
    expect(roomEntries({climate: 'climate.office'})).toStrictEqual([{climate: 'climate.office'}]);
    expect(listedThermostats(['climate.a', {climate: 'climate.b', icon: 'bed'}, {icon: 'bath'}])).toStrictEqual([
      'climate.a',
      'climate.b',
    ]);
  });
});

describe('writing a room', () => {
  test('a block with nothing beyond its thermostat is written as the thermostat alone', () => {
    expect(roomEntry({climate: 'climate.office'})).toBe('climate.office');
    expect(roomEntry({climate: 'climate.office', icon: '', image: '  ', name: null})).toBe('climate.office');
  });

  test('a block with more keeps them, without its empty keys', () => {
    expect(roomEntry({climate: 'climate.office', icon: 'desk', image: ''})).toStrictEqual({
      climate: 'climate.office',
      icon: 'desk',
    });
    // a block that lost its thermostat stays a block, for the config card to say what is missing
    expect(roomEntry({icon: 'desk'})).toStrictEqual({icon: 'desk'});
  });

  test('an icon given to a thermostat alone makes it a block, and taken away makes it the thermostat again', () => {
    const rooms = ['climate.living_room', 'climate.office'];
    const iconed = setRoomKey(rooms, 1, 'icon', 'desk');
    expect(iconed).toStrictEqual(['climate.living_room', {climate: 'climate.office', icon: 'desk'}]);
    expect(setRoomKey(iconed, 1, 'icon', undefined)).toStrictEqual(rooms);
    expect(checkConfig({rooms: iconed})).toStrictEqual([]);
  });

  test('only the room edited is written again: a block that says only its thermostat elsewhere stays a block', () => {
    const kept = {climate: 'climate.living_room'};
    const next = setRoomKey([kept, 'climate.office'], 1, 'image', '/local/office.webp');
    expect(next[0]).toBe(kept);
    expect(next[1]).toStrictEqual({climate: 'climate.office', image: '/local/office.webp'});
  });

  test('a lone room is edited as a list of one, and a place outside the list changes nothing', () => {
    expect(setRoomKey('climate.office', 0, 'icon', 'desk')).toStrictEqual([{climate: 'climate.office', icon: 'desk'}]);
    expect(setRoomKey(['climate.office'], 3, 'icon', 'desk')).toStrictEqual(['climate.office']);
    expect(setRoomKey(['climate.office'], -1, 'icon', 'desk')).toStrictEqual(['climate.office']);
  });

  test('the list given is never changed', () => {
    const rooms = Object.freeze(['climate.office', Object.freeze({climate: 'climate.den', icon: 'sofa'})]);
    expect(() => setRoomKey(rooms, 1, 'icon', 'bed')).not.toThrow();
    expect(rooms[1]).toStrictEqual({climate: 'climate.den', icon: 'sofa'});
  });

  test('a room added is its thermostat alone, at the end', () => {
    expect(addRoom(undefined, 'climate.office')).toStrictEqual(['climate.office']);
    expect(addRoom({climate: 'climate.den', icon: 'sofa'}, 'climate.office')).toStrictEqual([
      {climate: 'climate.den', icon: 'sofa'},
      'climate.office',
    ]);
  });
});
