// LightsCommands: what the Lights elements share to switch lights: the optimistic values, the command runner, the tile's bulb and its slide.
// Pattern: a Lit reactive controller composing the kit's `OptimisticController` and `CommandRunner` (ADR 0023), lifted out of <hp-lights-pane>
// so <hp-lights-room> (ADR 0039) sends the same commands through the same runner instead of a copy; the commands themselves are
// `commands.ts`'s pure tables.
// Must not: read an entity or the store, draw, or decide a command: the tables do, and the element hands in the tiles it read.
import type {ReactiveControllerHost} from 'lit';
import type {Command} from '../../core/commands.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {hasManualControlService} from '../../providers/adaptive-lighting.ts';
import {pairOf, setBrightness, toggleArea, toggleOne, type CommandTile, type LightServices} from './commands.ts';

/** What the house's Home Assistant can do for a room's commands (`hass.services`, which may not have arrived yet). */
export const lightServices = (services: Parameters<typeof hasManualControlService>[0]): LightServices => ({
  manualControl: hasManualControlService(services),
});

export class LightsCommands {
  private readonly optimistic: OptimisticController;
  private readonly runner: CommandRunner;

  /** `t` is the catalog's, asked at each run: the store arrives when the host connects, which is after the host is made. */
  constructor(host: ReactiveControllerHost & HTMLElement, t: () => Messages['t']) {
    this.optimistic = new OptimisticController(host);
    this.runner = new CommandRunner(host, {overlay: this.optimistic, t});
  }

  /** Runs the commands in order; false after the first failure (the runner has told the person why). */
  runAll(commands: Command[]): Promise<boolean> {
    return this.runner.runAll(commands);
  }

  /** The tile's bulb: its room (and its partner, which acts as one room) goes off if any is on, else on. Nothing when the tile is gone. */
  toggleArea<T extends CommandTile>(tiles: readonly T[], key: string): Promise<boolean> {
    const tile = tiles.find(t => t.key === key);
    return tile ? this.runner.runAll(toggleArea(pairOf(tile, tiles))) : Promise.resolve(true);
  }

  /** A slide on the tile ended: the room (and its partner) is set to `percent` by hand, as the sheet's brightness pill does. Nothing when the tile is gone. */
  dim<T extends CommandTile>(
    tiles: readonly T[],
    key: string,
    percent: number,
    services: LightServices,
  ): Promise<boolean> {
    const tile = tiles.find(t => t.key === key);
    return tile ? this.runner.runAll(setBrightness(pairOf(tile, tiles), percent, services)) : Promise.resolve(true);
  }

  /** A lamp's bulb: the button (a light group, or a loose light) is toggled on its own. */
  toggleLamp(id: string): Promise<boolean> {
    return this.runner.runAll(toggleOne(id));
  }

  /** A slide on a lamp ended, or its slider was released: the lamp's lights are set to `percent` by hand, which takes the room off Auto for them alone (`lampTile`). */
  dimLamp(lamp: CommandTile, percent: number, services: LightServices): Promise<boolean> {
    return this.runner.runAll(setBrightness([lamp], percent, services));
  }
}
