// CoverAsker: the cover's tiles' and sheet's way to act: close and stop at once, ask before opening a garage door or a gate, set a position or a tilt.
// Pattern: a thin subclass of the device layer's `DeviceAsker` (Template Method, Gamma et al.): the cover's rules (`asks`, `coverQuestion`) and its commands.
// Must not: word a string (`coverQuestion` does), or read an entity.
import type {ReactiveControllerHost} from 'lit';
import {DeviceAsker} from './ask.ts';
import {asks, asksPosition, coverQuestion, type CoverAction, type CoverInputs} from './covers.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {coverCommands} from '../providers/device-commands.ts';

const COMMAND = {open: coverCommands.open, close: coverCommands.close, stop: coverCommands.stop} as const;

export class CoverAsker extends DeviceAsker {
  constructor(host: ReactiveControllerHost & HTMLElement, t: () => Translate) {
    super(host, t, 'cover');
  }

  /** Runs `action` on `cover`, or asks first when it opens a garage door or a gate (spec 31). */
  act(cover: CoverInputs, action: CoverAction): void {
    if (asks(cover, action)) this.ask(cover.id, coverQuestion(cover, this.t()), () => COMMAND[action](cover.id));
    else this.send(COMMAND[action](cover.id));
  }

  /** Sets the position, 0 (closed) to 100 (open): a slide's end or the sheet's slider. Asks first when it opens a closed garage door or gate; returns whether it asked, so the slider goes back. */
  position(cover: CoverInputs, position: number): boolean {
    const rounded = Math.round(position);
    const command = () => coverCommands.setPosition(cover.id, rounded);
    if (!asksPosition(cover, this.overlay, rounded)) {
      this.send(command());
      return false;
    }
    this.ask(cover.id, coverQuestion(cover, this.t()), command);
    return true;
  }

  /** Sets the tilt, 0 to 100. */
  tilt(cover: CoverInputs, tilt: number): void {
    this.send(coverCommands.setTilt(cover.id, Math.round(tilt)));
  }

  /** Forgets the question when its cover has gone or can no longer be reached. */
  checkCovers(covers: readonly CoverInputs[]): void {
    this.check(id => covers.some(cover => cover.id === id && cover.available));
  }
}
