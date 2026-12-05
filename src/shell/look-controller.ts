// LookController: the look in force on this screen, resolved from its three owners (this browser, the person's user data and the house's system data; ADR 0050),
// and the settings as the rest of the panel reads them: the browser's own keys, with the keys of the look answered from the look in force.
// The first frame is painted from the browser's copy of the last look in force; when the person's user data has been read, the once-per-browser migration runs,
// the look is the person's (or this screen's, under "Only on this screen") and the copy is kept up to date. A read that fails leaves the copy in force.
// Pattern: a Lit reactive controller (Lit docs, Reactive Controllers) and a facade over the settings module (Gamma et al., Facade): `settings` keeps the
// module's interface (get, stored, set, subscribe), so the appearance and the Settings popup read and write as they always have; the pure rules
// (`resolveLook`, `migrate`, `lookPatch`: core/look.ts) decide, and the person's value is the shared `UserDataController` (remote-data.ts).
// Must not: draw, word or toast anything, make the first frame wait for the user data, or hold a setting of the device (This screen, the tab, the dock: ADR 0051).
import type {ReactiveController} from 'lit';
import {
  DEFAULT_LOOK,
  LOOK_SETTINGS,
  isLookSetting,
  lookOfSettings,
  lookPatch,
  migrate,
  resolveLook,
  settingsOfLook,
  type Look,
  type LookOwners,
  type Scope,
} from '../core/look.ts';
import type {PanelSettings, Settings} from '../core/settings.ts';
import {USER_DATA_KEY} from '../core/system-data.ts';
import type {RemoteDataHost} from '../ui/controllers/remote-data.ts';
import {UserDataController, type UserDataDeps} from '../ui/controllers/user-data.ts';

export interface LookControllerOptions {
  /** This browser's settings (core/settings.ts): its own choices, and the copy of the look that paints the first frame. */
  browser: PanelSettings;
  /** What the person's user data is read and written through; null until the panel has Home Assistant. */
  deps: () => UserDataDeps | null;
  /** The house's look (the system data's `look`), or null until it is read and when the house has none. */
  house: () => Partial<Look> | null;
  /** Saves a look as the house's (an admin's choice): the shell writes the system data. */
  saveHouse: (look: Look) => Promise<void>;
  /** The design this device starts in before anyone chooses one (ADR 0037). */
  deviceDesign: 'apple' | 'material';
}

export class LookController implements ReactiveController, LookOwners {
  /** The settings as the panel reads them: the look's keys from the look in force, every other key the browser's. */
  readonly settings: PanelSettings;
  private readonly user: UserDataController;
  private readonly listeners = new Set<() => void>();
  // the look the listeners were last told of, so a change that arrives with an update is told once
  private told = '';
  private migrated = false;

  constructor(
    host: RemoteDataHost,
    private readonly options: LookControllerOptions,
  ) {
    host.addController(this);
    this.user = new UserDataController(host, options.deps, USER_DATA_KEY);
    const {browser} = options;
    this.settings = {
      get: () => ({...browser.get(), ...settingsOfLook(this.look)}),
      stored: key => browser.stored(key),
      set: (key, value) => this.set(key, value),
      subscribe: listener => {
        this.listeners.add(listener);
        return () => void this.listeners.delete(listener);
      },
    };
    // the look is not asked here: the house's value is read through the host, which may not be whole yet
    browser.subscribe(() => this.tell());
  }

  /**
   * The person's user data as the shell element holds it: what else the shell element keeps in it (What's new's `seen_version`, spec 42) is written through it, so that its saves and the look's go one at a time
   * and neither reads the key before the other has written. An arranged page holds its own controller of the key, for the person's layouts, whose saves are not queued with these.
   */
  get userData(): UserDataController {
    return this.user;
  }

  /** The look in force: this screen's under "Only on this screen", else the person's once read (the browser's copy until then), then the house's, then the default. */
  get look(): Look {
    const {browser, house, deviceDesign} = this.options;
    const defaults = DEFAULT_LOOK(deviceDesign);
    const own = lookOfSettings(browser.get(), key => browser.stored(key));
    if (this.scope === 'device') return resolveLook(own, this.ready ? this.person : null, house(), defaults);
    if (!this.ready || !browser.stored('scope')) return resolveLook(own, null, house(), defaults);
    return resolveLook(null, this.person, house(), defaults);
  }

  /** "Only on this screen" is on (`device`), or the look follows the person (`person`). */
  get scope(): Scope {
    return this.options.browser.get().scope;
  }

  personal(): boolean {
    if (this.scope === 'device') return true;
    return this.ready && Object.keys(this.person ?? {}).length > 0;
  }

  async useHouse(): Promise<void> {
    const {house, deviceDesign} = this.options;
    if (this.scope === 'device') {
      // this screen keeps its own look: the house's is copied into it, every key, so nothing of the old one stays
      this.copyIntoBrowser(resolveLook(null, null, house(), DEFAULT_LOOK(deviceDesign)));
      return;
    }
    await this.user.set({look: {}});
  }

  async saveAsHouse(): Promise<void> {
    await this.options.saveHouse(this.look);
  }

  hostUpdate(): void {
    this.migrate();
    this.keepCopy();
    if (JSON.stringify(this.look) !== this.told) this.tell();
  }

  /** The person's user data has been read: their look, or that they have none, is known. */
  private get ready(): boolean {
    return this.options.deps() !== null && this.user.settled && !this.user.failed;
  }

  private get person(): Partial<Look> | null {
    return this.user.parsed.look ?? null;
  }

  // Once per browser, when the person's look is known: a browser that never stored a scope gives its look to a person who has none, or drops it for theirs.
  // A read that failed is no answer: the migration waits for a load that reads it.
  private migrate(): void {
    const {browser} = this.options;
    if (this.migrated || !this.ready) return;
    this.migrated = true;
    if (browser.stored('scope')) return;
    const own = lookOfSettings(browser.get(), key => browser.stored(key));
    const {scope, writePerson} = migrate({scopeStored: null, browser: own, person: this.person});
    if (writePerson) this.user.set({look: writePerson}).catch(() => {});
    browser.set('scope', scope);
  }

  // The browser keeps a copy of the person's look in force, so the next load paints its first frame from it (only the keys that differ are written)
  private keepCopy(): void {
    const {browser} = this.options;
    if (!this.ready || this.scope !== 'person' || !browser.stored('scope')) return;
    const want = settingsOfLook(this.look);
    const have = browser.get();
    for (const key of LOOK_SETTINGS) if (have[key] !== want[key]) browser.set(key, want[key]);
  }

  // A choice of the look goes to its owner: the person's user data (and the browser's copy) while the look follows the person, the browser alone under
  // "Only on this screen" or before the person's look is known. Every other setting is the browser's.
  private set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    const {browser} = this.options;
    if (key === 'scope') {
      this.setScope(value as Scope);
      return;
    }
    if (isLookSetting(key) && this.scope === 'person' && this.ready && browser.stored('scope')) {
      const patch = lookPatch(this.settings.get(), key, value);
      // the person's value changes at once (the save follows), so the copy written below agrees with it
      if (Object.keys(patch).length > 0) this.user.set(fresh => ({look: {...fresh?.look, ...patch}})).catch(() => {});
    }
    browser.set(key, value);
  }

  // Only on this screen: the look in force is copied into the browser first, every key, so nothing changes on screen at that moment; off, the person's is back
  private setScope(scope: Scope): void {
    if (scope === 'device') this.copyIntoBrowser(this.look);
    this.options.browser.set('scope', scope);
  }

  // every key of a look written to the browser, so nothing of the one before stays
  private copyIntoBrowser(look: Look): void {
    const settings = settingsOfLook(look);
    for (const key of LOOK_SETTINGS) this.options.browser.set(key, settings[key]);
  }

  // every listener hears each write of the browser, and a change of the look in force that came with an update (the person's or the house's arrived)
  private tell(): void {
    this.told = JSON.stringify(this.look);
    for (const listener of [...this.listeners]) listener();
  }
}
