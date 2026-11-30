// LockAsker: the lock's tiles' and sheet's way to act: lock at once, ask before unlocking or opening the latch, and before locking a lock that wants a code.
// Pattern: a thin subclass of the device layer's `DeviceAsker` (Template Method, Gamma et al.): the lock's rules (`asks`, `lockQuestion`) and its commands.
// Must not: keep a code, word a string (`lockQuestion` does), or read an entity.
import type {ReactiveControllerHost} from 'lit';
import {DeviceAsker} from './ask.ts';
import {asks, lockQuestion, type LockAction, type LockInputs} from './locks.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {lockCommands} from '../providers/device-commands.ts';

export class LockAsker extends DeviceAsker {
  constructor(host: ReactiveControllerHost & HTMLElement, t: () => Translate) {
    super(host, t, 'lock');
  }

  /** Runs `action` on `lock`, or asks first when it is a sensitive one (spec 31): unlocking and the latch always, locking when the lock wants a code. */
  act(lock: LockInputs, action: LockAction): void {
    if (asks(lock, action))
      this.ask(lock.id, lockQuestion(lock, action, this.t()), code => lockCommands[action](lock.id, code));
    else this.send(lockCommands[action](lock.id));
  }

  /** Forgets the question when its lock has gone or can no longer be reached. */
  checkLocks(locks: readonly LockInputs[]): void {
    this.check(id => locks.some(lock => lock.id === id && lock.available));
  }
}
