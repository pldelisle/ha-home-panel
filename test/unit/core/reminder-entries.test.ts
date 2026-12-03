// The smart stack's reminders as House settings edits them (src/core/reminder-entries.ts, spec 42, Install 13): a lone reminder reads as a list of one, a key set writes that reminder alone
// back without its empty keys, a new one is an empty block the config card asks a time of, and a time is said the way the native time field takes it.
import {describe, expect, test} from 'vitest';
import {checkConfig} from '../../../src/core/config.ts';
import {
  addReminder,
  fieldTime,
  reminderBlock,
  reminderEntries,
  setReminderKey,
} from '../../../src/core/reminder-entries.ts';

const BEDTIME = {at: '20:00', title: 'Bedtime', text: "The kids' lamp goes to night mode", lead: 30};

describe('reading', () => {
  test('a list as it is, a lone reminder as a list of one, and nothing as none', () => {
    expect(reminderEntries([BEDTIME])).toStrictEqual([BEDTIME]);
    expect(reminderEntries(BEDTIME)).toStrictEqual([BEDTIME]);
    expect(reminderEntries(undefined)).toStrictEqual([]);
    expect(reminderEntries(null)).toStrictEqual([]);
  });

  test('a reminder that is not a block reads as an empty one', () => {
    expect(reminderBlock(BEDTIME)).toBe(BEDTIME);
    expect(reminderBlock('20:00')).toStrictEqual({});
  });
});

describe('the edits', () => {
  test('a key set writes that reminder alone, and an empty value takes the key away', () => {
    const list = [BEDTIME, {at: '7:00'}];
    expect(setReminderKey(list, 1, 'title', 'Wake up')).toStrictEqual([BEDTIME, {at: '7:00', title: 'Wake up'}]);
    expect(setReminderKey(list, 0, 'text', ' ')).toStrictEqual([
      {at: '20:00', title: 'Bedtime', lead: 30},
      {at: '7:00'},
    ]);
    expect(setReminderKey(list, 0, 'lead', null)[0]).toStrictEqual({
      at: '20:00',
      title: 'Bedtime',
      text: "The kids' lamp goes to night mode",
    });
    expect(setReminderKey(BEDTIME, 0, 'at', '21:30')).toStrictEqual([{...BEDTIME, at: '21:30'}]);
    // the list given is never changed, and the other reminders are the very same
    expect(list[1]).toStrictEqual({at: '7:00'});
    expect(setReminderKey(list, 1, 'lead', 5)[0]).toBe(BEDTIME);
  });

  test('a place outside the list changes nothing', () => {
    expect(setReminderKey([BEDTIME], 3, 'title', 'x')).toStrictEqual([BEDTIME]);
    expect(setReminderKey([BEDTIME], -1, 'title', 'x')).toStrictEqual([BEDTIME]);
    expect(setReminderKey([BEDTIME], 0.5, 'title', 'x')).toStrictEqual([BEDTIME]);
  });

  test('a new reminder is an empty block at the end, whose time the config card asks for', () => {
    expect(addReminder(undefined)).toStrictEqual([{}]);
    expect(addReminder(BEDTIME)).toStrictEqual([BEDTIME, {}]);
    expect(checkConfig({idle_stack: {reminders: addReminder(undefined)}}).map(p => p.path)).toStrictEqual([
      'idle_stack.reminders[0]',
    ]);
  });
});

describe('fieldTime', () => {
  test('a time of day as HH:MM, with its leading zero and without spaces', () => {
    expect(fieldTime('20:00')).toBe('20:00');
    expect(fieldTime('8:05')).toBe('08:05');
    expect(fieldTime(' 7:30 ')).toBe('07:30');
  });

  test('anything else is no time', () => {
    for (const at of [undefined, 830, '8pm', '24:00', '12:60', '1230', '']) expect(fieldTime(at), String(at)).toBe('');
  });
});
