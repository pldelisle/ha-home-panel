// The Car commands: what a tap on the charger's or the car's controls asks Home Assistant for, as `Command` data.
// Pattern: Command (Gamma et al.) built by pure functions; the kit's `CommandRunner` sends them, an element holds the value each `holds` key names in the panel's overlay (ADR 0023). Charge now is the helper's `input_boolean`. The pause switch is
// the provider's (`wallboxCommands.pause`: the live pill runs it too). The rules are the legacy `carControl`'s, deleted in #253; the question before remote start and unlock is the element's `<hp-dialog>`.
// Must not: send anything, read the store or the clock, or word a string (`done` is a catalog key, the runner words it; a name or a time arrives already written).
import type {Command} from '../../core/commands.ts';
import type {CarRef} from '../../providers/fordpass.ts';
import {wallboxCommands} from '../../providers/wallbox.ts';
import {K} from './keys.ts';

/** The charger's amps, its lock or its switch, as a command names it: the entity. */
interface Target {
  id: string;
}

/** The car's three heaters, which differ only in the switch and the name the toast says. */
export type Heater = 'windshield' | 'rear' | 'wheel';

/** The key of each heater's switch, under the car's prefix. */
export const HEATER_SWITCHES: Readonly<Record<Heater, string>> = {
  windshield: 'rccdefrostfront',
  rear: 'rccdefrostrear',
  wheel: 'rccsteeringwheel',
};

const turn = (on: boolean) => (on ? 'turn_on' : 'turn_off');

/** Sets the Wallbox's current limit, which shows the new value at once. */
export const setAmps = (amps: Target, value: number): Command => ({
  domain: 'number',
  service: 'set_value',
  data: {entity_id: amps.id, value},
  holds: [K.amps(amps.id)],
  done: {key: 'car.ampsSet', values: {n: value}},
});

/** Turns the charging switch on or off, shown at once: the provider's command, which the live pill's "Pause charging" runs too. */
export const togglePause = wallboxCommands.pause;

/** Turns the "Charge now" helper on or off, shown at once; Home Assistant's own automation does the charging. The element asks first while a Hilo challenge runs. */
export const toggleChargeNow = (helper: Target, on: boolean): Command => ({
  domain: 'input_boolean',
  service: turn(on),
  data: {entity_id: helper.id},
  holds: [K.chargeNow(helper.id)],
  done: {key: on ? 'car.chargeNowOn' : 'car.chargeNowOff'},
});

/**
 * Stops tonight's charging: turns off Charge now and the night window together, shown at once; Home Assistant's package then pauses the charger
 * and opens the window again at 23:00.
 */
export const stopCharging = (helper: Target, night: Target): Command => ({
  domain: 'input_boolean',
  service: 'turn_off',
  data: {entity_id: [helper.id, night.id]},
  holds: [K.chargeNow(helper.id), K.night(night.id)],
  done: {key: 'car.chargingStopped'},
});

/** What a tap on Charge now sends: on, Charge now; off, Charge now alone, or with the night window while it is open (tonight's charge stops). */
export const chargeNowTap = ({id, on, night}: {id: string; on: boolean; night: string | null}): Command =>
  on && night !== null ? stopCharging({id}, {id: night}) : toggleChargeNow({id}, !on);

/** Locks or unlocks the charger, shown at once. */
export const toggleChargerLock = (lock: Target, on: boolean): Command => ({
  domain: 'lock',
  service: on ? 'lock' : 'unlock',
  data: {entity_id: lock.id},
  holds: [K.chargerLock(lock.id)],
  done: {key: on ? 'car.chargerLocked' : 'car.chargerUnlocked'},
});

/** Starts the car's remote start or stops it, shown at once. The element asks first, in a dialog (ADR 0036). */
export const remoteStart = (car: CarRef, on: boolean): Command => {
  const id = car.id('switch', 'ignition');
  return {
    domain: 'switch',
    service: turn(on),
    data: {entity_id: id},
    holds: [K.ignition(id)],
    done: {key: on ? 'car.remoteStartSent' : 'car.remoteStartStopped'},
  };
};

/** Turns one of the three heaters on or off, shown at once; `name` is the heater as its button says it, which the toast repeats. */
export const toggleHeater = (car: CarRef, heater: Heater, on: boolean, name: string): Command => {
  const id = car.id('switch', HEATER_SWITCHES[heater]);
  return {
    domain: 'switch',
    service: turn(on),
    data: {entity_id: id},
    holds: [K.heater(id)],
    done: {key: on ? 'car.heaterOn' : 'car.heaterOff', values: {name}},
  };
};

/** Honks the horn and flashes the lights: presses the car's button, which has no state to show. */
export const honk = (button: Target): Command => ({
  domain: 'button',
  service: 'press',
  data: {entity_id: button.id},
  done: {key: 'car.honkSent'},
});

/** Locks the car's doors, shown at once. */
export const lockCar = (car: CarRef): Command => doors(car, true);

/** Unlocks the car's doors, shown at once. The element asks first, in a dialog (ADR 0036). */
export const unlockCar = (car: CarRef): Command => doors(car, false);

function doors(car: CarRef, locked: boolean): Command {
  const id = car.id('lock', 'doorlock');
  return {
    domain: 'lock',
    service: locked ? 'lock' : 'unlock',
    data: {entity_id: id},
    holds: [K.doorLock(id)],
    done: {key: locked ? 'car.lockSent' : 'car.unlockSent'},
  };
}
