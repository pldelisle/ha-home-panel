// WhatsNewController: the release the signed-in person last saw (`seen_version` in their user data, spec 41 and spec 42, Install 16): whether an update came since, the record a first visit makes, and what closing the sheet writes.
// Pattern: a Lit reactive controller (Lit docs, Reactive Controllers) over the shell's one `UserDataController` (remote-data.ts, the look's: `LookController.userData`): the value is the person's, the same on every device they sign in to,
// read when the panel answers and written through, each write reading the key again first so a key this screen never saw is kept; sharing the controller makes its saves and the look's go one at a time, so a first visit's record never overwrites a look chosen at the same moment. The rules (`updatedSince`, `isVersion`, `compareVersions`) are the core's.
// Must not: open a sheet or decide when it is quiet enough to (the shell does, with `firstRunDue`), fetch the changelog, toast or draw anything, record a version before the person's data has been read (a failed read is no answer), or lower a version on record.
import type {ReactiveController} from 'lit';
import {compareVersions, isVersion, updatedSince} from '../core/whats-new.ts';
import type {RemoteDataHost} from '../ui/controllers/remote-data.ts';
import type {UserDataController, UserDataDeps} from '../ui/controllers/user-data.ts';

export interface WhatsNewOptions {
  /** The person's user data, as the shell holds it (the look controller's). */
  user: UserDataController;
  /** What the person's user data is read and written through; null until the panel has Home Assistant. */
  deps: () => UserDataDeps | null;
  /** The running panel's version. */
  version: string;
}

export class WhatsNewController implements ReactiveController {
  // the first visit is recorded once for each load of the page, whatever Home Assistant answers
  private recorded = false;

  constructor(
    host: RemoteDataHost,
    private readonly options: WhatsNewOptions,
  ) {
    // the user data's own read comes first in each update (its controller was added to the host before this one), so this controller sees the answer in the update after it
    host.addController(this);
  }

  /** The release the person last saw, or '' when they have none on record (or it is not a version). Read once the data is `known`. */
  get seen(): string {
    return this.options.user.parsed.seen_version ?? '';
  }

  /** The person's user data has been read, and the read answered: what it says about the version is Home Assistant's. */
  get known(): boolean {
    return this.options.deps() !== null && this.options.user.settled && !this.options.user.failed;
  }

  /** An update came since the person last looked: they have a version on record and the running one is newer. */
  get due(): boolean {
    return this.known && updatedSince(this.seen, this.options.version);
  }

  // a first visit: nothing is on record, so the running version is, and nothing shows. The write reads the key first, so a version another device recorded a moment ago is kept.
  hostUpdate(): void {
    if (this.recorded || !this.known || this.seen !== '') return;
    this.recorded = true;
    this.write();
  }

  /** The person has seen this release's news (the sheet closed): it is on record, unless a newer one already is. */
  markSeen(): void {
    this.write();
  }

  private write(): void {
    const {version} = this.options;
    this.options.user
      .set(fresh => {
        const had = fresh?.seen_version;
        return isVersion(had) && compareVersions(had, version) >= 0 ? {} : {seen_version: version};
      })
      .catch(() => {});
  }
}
