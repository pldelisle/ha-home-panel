// AlarmAsker: the alarm's sheet's way to act: arm at once, or ask for the code first when the panel wants one; always ask before disarming.
// Pattern: a thin subclass of the device layer's `DeviceAsker` (Template Method, Gamma et al.): the alarm's rules (`asks`, `alarmQuestion`) and its commands.
// Must not: keep a code (it goes into the call's data only), word a string (`alarmQuestion` does), or read an entity.
import type {ReactiveControllerHost} from 'lit';
import {DeviceAsker} from './ask.ts';
import {alarmQuestion, asks, type AlarmAction, type AlarmInputs} from './alarms.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {alarmCommands, type DeviceCommand} from '../providers/device-commands.ts';

const commandOf = (alarm: AlarmInputs, action: AlarmAction, code?: string): DeviceCommand =>
  action === 'disarm' ? alarmCommands.disarm(alarm.id, code) : alarmCommands.arm(alarm.id, action, code);

export class AlarmAsker extends DeviceAsker {
  constructor(host: ReactiveControllerHost & HTMLElement, t: () => Translate) {
    super(host, t, 'alarm');
  }

  /** Runs `action` on `alarm`, or asks first (spec 31): disarming always, arming when the panel wants the code. */
  act(alarm: AlarmInputs, action: AlarmAction): void {
    if (asks(alarm, action))
      this.ask(alarm.id, alarmQuestion(alarm, action, this.t()), code => commandOf(alarm, action, code));
    else this.send(commandOf(alarm, action));
  }

  /** Forgets the question when its alarm has gone or can no longer be reached. */
  checkAlarms(alarms: readonly AlarmInputs[]): void {
    this.check(id => alarms.some(alarm => alarm.id === id && alarm.available));
  }
}
