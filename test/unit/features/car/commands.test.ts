// The Car commands as data: the expected objects are literals, so a renamed service, entity, key or toast is a failing test.
import {describe, expect, test} from 'vitest';
import {
  HEATER_SWITCHES,
  honk,
  lockCar,
  remoteStart,
  setAmps,
  toggleChargerLock,
  toggleHeater,
  togglePause,
  chargeNowTap,
  stopCharging,
  toggleChargeNow,
  unlockCar,
} from '../../../../src/features/car/commands.ts';
import {K} from '../../../../src/features/car/keys.ts';
import {wallboxCommands} from '../../../../src/providers/wallbox.ts';

const car = {prefix: 'fordpass_t', id: (domain: string, key: string) => `${domain}.fordpass_t_${key}`};

describe('the charger', () => {
  test('setAmps sets the Wallbox’s current and holds it under the number’s key', () => {
    expect(setAmps({id: 'number.charger_max_current'}, 32)).toEqual({
      domain: 'number',
      service: 'set_value',
      data: {entity_id: 'number.charger_max_current', value: 32},
      holds: ['number.charger_max_current:amps'],
      done: {key: 'car.ampsSet', values: {n: 32}},
    });
  });

  test('toggleChargeNow turns the helper on or off and holds it under its own key', () => {
    expect(toggleChargeNow({id: 'input_boolean.ev_charge_now'}, true)).toEqual({
      domain: 'input_boolean',
      service: 'turn_on',
      data: {entity_id: 'input_boolean.ev_charge_now'},
      holds: ['input_boolean.ev_charge_now:charge-now'],
      done: {key: 'car.chargeNowOn'},
    });
    expect(toggleChargeNow({id: 'input_boolean.ev_charge_now'}, false)).toMatchObject({service: 'turn_off'});
  });

  test('stopCharging turns Charge now and the night window off in one call, holding both', () => {
    expect(stopCharging({id: 'input_boolean.ev_charge_now'}, {id: 'input_boolean.ev_night_charge'})).toEqual({
      domain: 'input_boolean',
      service: 'turn_off',
      data: {entity_id: ['input_boolean.ev_charge_now', 'input_boolean.ev_night_charge']},
      holds: ['input_boolean.ev_charge_now:charge-now', 'input_boolean.ev_night_charge:night-charge'],
      done: {key: 'car.chargingStopped'},
    });
  });

  test('a tap on Charge now: on turns it on, off stops the night too while it is open', () => {
    const id = 'input_boolean.ev_charge_now';
    expect(chargeNowTap({id, on: false, night: null})).toMatchObject({service: 'turn_on', data: {entity_id: id}});
    expect(chargeNowTap({id, on: true, night: null})).toMatchObject({service: 'turn_off', data: {entity_id: id}});
    expect(chargeNowTap({id, on: true, night: 'input_boolean.ev_night_charge'})).toMatchObject({
      service: 'turn_off',
      data: {entity_id: [id, 'input_boolean.ev_night_charge']},
    });
  });

  test('togglePause is the provider’s, which the live pill runs too: one definition', () => {
    expect(togglePause).toBe(wallboxCommands.pause);
    expect(togglePause({id: 'switch.charger_pause'}, false)).toEqual({
      domain: 'switch',
      service: 'turn_off',
      data: {entity_id: 'switch.charger_pause'},
      done: {key: 'car.chargingOff'},
      holds: ['switch.charger_pause:pause'],
    });
  });

  test.each([
    [true, 'lock', 'car.chargerLocked'],
    [false, 'unlock', 'car.chargerUnlocked'],
  ] as const)('toggleChargerLock(%s) is lock.%s, held under the charger’s key', (on, service, key) => {
    expect(toggleChargerLock({id: 'lock.charger_lock'}, on)).toEqual({
      domain: 'lock',
      service,
      data: {entity_id: 'lock.charger_lock'},
      holds: ['lock.charger_lock:charger-lock'],
      done: {key},
    });
  });
});

describe('the car', () => {
  test.each([
    [true, 'turn_on', 'car.remoteStartSent'],
    [false, 'turn_off', 'car.remoteStartStopped'],
  ] as const)('remoteStart(%s) is switch.%s on the ignition', (on, service, key) => {
    expect(remoteStart(car, on)).toEqual({
      domain: 'switch',
      service,
      data: {entity_id: 'switch.fordpass_t_ignition'},
      holds: ['switch.fordpass_t_ignition:ignition'],
      done: {key},
    });
  });

  test.each([
    ['windshield', 'switch.fordpass_t_rccdefrostfront', 'Heated windshield'],
    ['rear', 'switch.fordpass_t_rccdefrostrear', 'Rear defrost'],
    ['wheel', 'switch.fordpass_t_rccsteeringwheel', 'Heated wheel'],
  ] as const)('toggleHeater(%s) turns its own switch and says its name', (heater, id, name) => {
    expect(toggleHeater(car, heater, true, name)).toEqual({
      domain: 'switch',
      service: 'turn_on',
      data: {entity_id: id},
      holds: [`${id}:heater`],
      done: {key: 'car.heaterOn', values: {name}},
    });
    expect(toggleHeater(car, heater, false, name)).toMatchObject({service: 'turn_off', done: {key: 'car.heaterOff'}});
    expect(HEATER_SWITCHES[heater]).toBe(id.replace('switch.fordpass_t_', ''));
  });

  test('honk presses the button it is given, and holds nothing: a button has no state', () => {
    expect(honk({id: 'button.fordpass_t_hafdefault'})).toEqual({
      domain: 'button',
      service: 'press',
      data: {entity_id: 'button.fordpass_t_hafdefault'},
      done: {key: 'car.honkSent'},
    });
  });

  test('lockCar and unlockCar are lock.lock and lock.unlock on the door lock, held under its key', () => {
    expect(lockCar(car)).toEqual({
      domain: 'lock',
      service: 'lock',
      data: {entity_id: 'lock.fordpass_t_doorlock'},
      holds: ['lock.fordpass_t_doorlock:door-lock'],
      done: {key: 'car.lockSent'},
    });
    expect(unlockCar(car)).toEqual({
      domain: 'lock',
      service: 'unlock',
      data: {entity_id: 'lock.fordpass_t_doorlock'},
      holds: ['lock.fordpass_t_doorlock:door-lock'],
      done: {key: 'car.unlockSent'},
    });
  });

  test('every command holds under the key the model reads it by', () => {
    expect(lockCar(car).holds).toEqual([K.doorLock('lock.fordpass_t_doorlock')]);
    expect(remoteStart(car, true).holds).toEqual([K.ignition('switch.fordpass_t_ignition')]);
    expect(setAmps({id: 'number.a'}, 16).holds).toEqual([K.amps('number.a')]);
  });
});
