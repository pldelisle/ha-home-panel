// ValveAsker: the valve's tiles' and sheet's way to act: close at once, ask before opening, set a position.
// Pattern: a thin subclass of the device layer's `DeviceAsker` (Template Method, Gamma et al.): the valve's rules (`asks`, `valveQuestion`) and its commands.
// Must not: word a string (`valveQuestion` does), or read an entity.
import type {ReactiveControllerHost} from 'lit';
import {DeviceAsker} from './ask.ts';
import {asks, valveQuestion, type ValveAction, type ValveInputs} from './valves.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {valveCommands} from '../providers/device-commands.ts';

const COMMAND = {open: valveCommands.open, close: valveCommands.close} as const;

export class ValveAsker extends DeviceAsker {
  constructor(host: ReactiveControllerHost & HTMLElement, t: () => Translate) {
    super(host, t, 'valve');
  }

  /** Runs `action` on `valve`, or asks first when it opens one (spec 31): closing never asks. */
  act(valve: ValveInputs, action: ValveAction): void {
    if (asks(action)) this.ask(valve.id, valveQuestion(valve, this.t()), () => COMMAND[action](valve.id));
    else this.send(COMMAND[action](valve.id));
  }

  /** Sets the position, 0 (closed) to 100 (open). Never asks: it is the sheet's slider. */
  position(valve: ValveInputs, position: number): void {
    this.send(valveCommands.setPosition(valve.id, Math.round(position)));
  }

  /** Forgets the question when its valve has gone or can no longer be reached. */
  checkValves(valves: readonly ValveInputs[]): void {
    this.check(id => valves.some(valve => valve.id === id && valve.available));
  }
}
