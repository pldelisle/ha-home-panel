// <hp-settings-popup>: the Control Center popup behind the gear (appearance and where the dock sits, text size, Sleep now, design, glass or colour, and on a tablet
// This screen: Sleep now, Sleep after and While asleep, Night, Wake when someone is near, Open on and Kiosk, the device's own, ADR 0051), in its own shadow root.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the settings module, an observer of it (Gamma et al.); a choice is a
// `settings.set` and the shell's AppearanceController applies it; "Sleep now" and, on the phone, Done go up as events (Lit docs, Events).
// It is macOS's Control Center (HIG, Toggles): a module's round icon toggles it in one tap, its label opens a submenu inside the popup, with a back chevron;
// Escape and the chevron go back to the modules and focus returns to the module that opened it. One markup for both designs, drawn by each design's own roles.
// Under Material the glass choices are not drawn (glass is Apple's) and the seven seeds take their place, as swatches of each seed's own scheme (the Colour module).
// A glass is a colour, so it is a swatch with its name and a check (HIG, Color). The decisions (the next appearance, the text steps) are core/settings-choices.ts's.
// Its words are catalog messages: the French rewrite layer cannot see inside this root (ADR 0019, ADR 0013).
// At the top, whose the look is (spec 41, ADR 0050): "Only on this screen", a switch (`scope`, which the shell's LookController answers), "Use the house's look",
// which drops the person's own, and for an admin "Use this as the house's look", which asks with the kit's <hp-dialog> first (`lookOwnersContext`, D5).
// An admin on a page that can be arranged also gets "Edit this page" (`arrangeable`), which only asks (`edit-page`): the shell closes the popup and starts edit mode (spec 40).
// An admin also gets "House settings" (`admin`), which asks for its sheet with a `SheetRequestEvent` (ADR 0021): the shell closes the popup and opens it (spec 42).
// Everyone gets "What's new" (`whatsNew.open`), which asks the same way for the sheet of the running release's sentences (spec 42, Install 16).
// Everyone also gets "Show the tour" (`tour.show`), which only asks (`show-tour`): the shell closes the popup and walks the tour again (spec 42, Install 15).
// An admin also gets People (spec 41), a submenu drawn by <hp-people-settings>, whose switches go up as `look-only-change` for the shell to save (ADR 0052).
// Its two sliders are the kit's <hp-slider>, which says `slider-input` as it moves, so a setting follows the finger as the native range's `input` did.
// This screen's two choices are the kit's <hp-seg>; a phone never sleeps by itself, so it keeps Sleep now as a module and has no This screen (spec 41, D12).
// Under them Night, a row with the kit's <hp-switch> as Auto's, and two native time fields, and Wake when someone is near, the house's presence sensors (`presenceSensors`,
// which leaves out a camera's) by room, a native check box each (spec 41, D13); a write of the list drops a chosen sensor the house no longer offers.
// Then Open on, a native select of Last used, the dock's rows and the rooms (`screen.openOn`, the shell's: a key that no longer exists shows as Home), and Kiosk,
// a switch, with under it the two lines of its real state (`screen.kiosk`, the shell's KioskController's: the sidebar hidden, the screen kept awake or not here) (spec 41, D14).
// "Now Playing on the idle clock" (spec 47) is a switch row of the device's too: in This screen under While asleep, and on a phone, which has no This screen, at the end of the modules.
// At the foot, beside the version, Copy diagnostics (spec 42, Install 17): the text and the ways out of the device are the shell's (`diagnostics`); the popup only presses them and, where neither
// the share sheet nor the clipboard answers, shows the text in a box to select, under the version.
// Must not: apply a setting, open or close itself (its container is the shell's, Done only asks), know the idle timer, or build the diagnostics text.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, type PropertyValues} from 'lit';
import {live} from 'lit/directives/live.js';
import {ifDefined} from 'lit/directives/if-defined.js';
import {rejectionReason, type PanelApi} from '../core/api.ts';
import {photoId, photoUrl} from '../core/photo.ts';
import {downscalePhoto} from './photo-upload.ts';
import {BLURS} from '../core/blur.ts';
import {DOCKS, parseDock} from '../core/dock.ts';
import {registriesOf} from '../core/registry.ts';
import {
  ASLEEP,
  NIGHT_DEFAULT,
  SLEEP_AFTER,
  parseAsleep,
  parseOpenOn,
  parseSleepAfter,
  parseTime,
  presenceSensors,
  wakeOnAfter,
  type Asleep,
  type SleepAfter,
} from '../core/sleep.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {PanelSettings} from '../core/settings.ts';
import {TEXT_STEPS, stepOfText, textAfterAuto, textAtStep, toggleAppearance} from '../core/settings-choices.ts';
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../ui/controllers/store-controller.ts';
import {apiContext, lookOwnersContext, settingsContext} from '../ui/contexts.ts';
import type {LookOwners} from '../core/look.ts';
import '../ui/dialog.ts'; // defines <hp-dialog>
import {ico} from '../ui/icons.ts';
import {SEEDS, SEED_IDS, seedHex, type SeedChoice} from '../core/seeds.ts';
import {safeAccent} from '../core/accent.ts';
import {photoAccent} from './frost-canvas.ts';
import {seedSwatch} from './material-scheme.ts';
import {moveTo, tabStop} from '../ui/seg-keys.ts';
import type {SegChangeDetail, SegOption} from '../ui/seg.ts';
import '../ui/seg.ts'; // defines <hp-seg>
import type {SliderDetail} from '../ui/slider.ts';
import '../ui/slider.ts'; // defines <hp-slider>
import type {SwitchChangeDetail} from '../ui/switch.ts';
import '../ui/switch.ts'; // defines <hp-switch>
import {common, settings} from '../ui/styles/index.ts';
import './people-settings.ts'; // defines <hp-people-settings>
import {cssUrl} from '../core/frost.ts';
import {dockChoosable, houseOffered} from './appearance-rules.ts';
import {SheetRequestEvent, ToastEvent} from '../ui/events.ts';
import {deliverDiagnostics, type DiagnosticsPort} from './diagnostics.ts';
import {HOUSE_SETTINGS_SHEET} from './sheets.ts';
import {WHATS_NEW_SHEET} from '../features/whats-new/sheets.ts'; // the id alone: Settings' What's new row asks the shell for the sheet (spec 42, Install 16)
import type {KioskState} from './kiosk.ts';

/** What This screen offers and reports, from the shell: the pages it may open on, in the dock's order then the rooms', and Kiosk's real state. */
export interface ScreenInfo {
  openOn: readonly {key: string; name: string; room: boolean}[];
  kiosk: KioskState;
}

// the text-size slider ticks at each step, and the transparency slider under a finger every ten percent and at each end
const TEXT_STEP_MARKERS = TEXT_STEPS.map((_, index) => index);
const TRANSPARENCY_DETENT = 10;

// the two designs, in the order the Design submenu lists them: the value the settings keep and the message that names it
const DESIGNS: readonly (readonly [string, MessageKey])[] = [
  ['apple', 'settings.design.apple'],
  ['material', 'settings.design.material'],
];
// the message that names each text size the slider stands on (Auto is the switch's)
const TEXT_STEP_NAMES: Record<string, MessageKey> = {
  smaller: 'settings.text.smaller',
  normal: 'settings.text.normal',
  large: 'settings.text.large',
  larger: 'settings.text.larger',
};
const GLASSES: readonly (readonly [string, MessageKey])[] = [
  ['none', 'settings.glass.none'],
  ['dawn', 'settings.glass.dawn'],
  ['lake', 'settings.glass.lake'],
  ['meadow', 'settings.glass.meadow'],
  ['ember', 'settings.glass.ember'],
  ['aurora', 'settings.glass.aurora'],
  ['sand', 'settings.glass.sand'],
  ['sky', 'settings.glass.sky'],
];
// House, after None, when the config has a house picture to be the wallpaper: choosing it puts the picture back over the glass choices
const HOUSE: readonly [string, MessageKey] = ['house', 'settings.glass.house'];

// the three surfaces, in the order the Surface group lists them (Glass, Frosted, Paper): the stored `blur` value and the message that names it
const BLUR_NAMES: Record<(typeof BLURS)[number], MessageKey> = {
  live: 'settings.surface.live',
  light: 'settings.surface.light',
  off: 'settings.surface.off',
};

// the places the dock may sit, in the order the Navigation group lists them: the value the settings keep and the message that names it
const DOCK_NAMES: Record<(typeof DOCKS)[number], MessageKey> = {
  bottom: 'settings.dock.bottom',
  side: 'settings.dock.side',
  'side-labels': 'settings.dock.sideLabels',
};

// the seeds, in the order the popup lists them, and the message that names each: the wallpapers' names, and House's own
const SEED_NAMES: Record<SeedChoice, MessageKey> = {
  house: 'settings.seed.house',
  dawn: 'settings.glass.dawn',
  lake: 'settings.glass.lake',
  meadow: 'settings.glass.meadow',
  ember: 'settings.glass.ember',
  aurora: 'settings.glass.aurora',
  sand: 'settings.glass.sand',
  custom: 'settings.accent.custom',
};
// the seven, then the person's own colour as the seed (spec 41, D8)
const SEED_CHOICES: readonly SeedChoice[] = [...SEED_IDS, 'custom'];
// a colour as the hex field takes it: six hex digits, the # optional
const HEX_TYPED = /^#?([0-9a-f]{6})$/i;

// the three ways of being asleep, in the order While asleep lists them, and the message that names each
// the five themes, in the order the Appearance submenu lists them: the value the look keeps, the message that names it and the line under it (spec 41, D7)
const THEMES: readonly (readonly [string, MessageKey, MessageKey?])[] = [
  ['light', 'settings.theme.light'],
  ['dark', 'settings.theme.dark'],
  ['auto', 'settings.theme.auto', 'settings.theme.autoCaption'],
  ['sun', 'settings.theme.sun', 'settings.theme.sunCaption'],
  ['times', 'settings.theme.times'],
];
// Between two times, when no hours were chosen yet: dark from eight in the evening to seven in the morning
const DARK_DEFAULT = {darkFrom: '20:00', darkTo: '07:00'} as const;

const ASLEEP_NAMES: Record<Asleep, MessageKey> = {
  clock: 'settings.screen.clock',
  dim: 'settings.screen.dim',
  black: 'settings.screen.black',
};

// what the popup shows: the modules, or the submenu of one of them (`glass` is the Colour submenu under Material, `screen` is This screen, a tablet's, `people` is People)
type View = 'modules' | 'appearance' | 'text' | 'design' | 'glass' | 'screen' | 'people';

export class SettingsPopup extends LitElement {
  static override properties = {
    version: {},
    statistics: {type: Boolean},
    open: {type: Boolean},
    arrangeable: {type: Boolean},
    admin: {type: Boolean},
    screen: {attribute: false},
    lookOnly: {attribute: false},
    hideSensitive: {attribute: false},
    diagnostics: {attribute: false},
    shownDiagnostics: {state: true},
    view: {state: true},
    askHouse: {state: true},
    lookError: {state: true},
    hexInvalid: {state: true},
    uploading: {state: true},
  };
  /** The build's version, which the line at the foot says; the shell passes it so this file knows no build constant. */
  declare version: string;
  /** The history behind the charts has loaded: the line at the foot adds that it is refreshed every 15 minutes. */
  declare statistics: boolean;
  /** The popup is showing: when it closes, it starts over at the modules. The shell passes it. */
  declare open: boolean;
  /** An admin is on a page that can be arranged: "Edit this page" is drawn (spec 40). The shell passes it. */
  declare arrangeable: boolean;
  /** The signed-in user is an admin: "House settings" is drawn (spec 42). The shell passes it. */
  declare admin: boolean;
  /** This screen's pages to open on and Kiosk's state; the shell passes it, through the header. */
  declare screen: ScreenInfo | undefined;
  /** The ids the house names look-only, for People; the shell passes them. */
  declare lookOnly: readonly string[];
  /** The house hides the sensitive kinds from people who are not admins (spec 41, D16), for People; the shell passes it. */
  declare hideSensitive: boolean;
  /** The diagnostics text and the ways to take it away (spec 42, Install 17); the shell passes them, and the button is not drawn without. */
  declare diagnostics: DiagnosticsPort | undefined;
  /** The text of the diagnostics, while neither the share sheet nor the clipboard took it: it is in a box to select. */
  declare private shownDiagnostics: string | null;
  declare private view: View;
  /** "Use this as the house's look" is asking first (spec 41, D5). */
  declare private askHouse: boolean;
  /** Why the last change of the look's owner was not saved, until the next one. */
  declare private lookError: string;
  /** The text of the hex field is not a colour (spec 41, D8); the look keeps its last good one. */
  declare private hexInvalid: boolean;
  /** A photo the person chose is being brought down and uploaded (spec 41, D9): Choose a photo waits. */
  declare private uploading: boolean;

  static override styles = [common, settings];

  // `t` comes from the store, which this popup reads no entity of; the theme in force from the appearance
  private readonly store = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private source: PanelSettings | undefined;
  /** What the popup may ask of the look's owners (the shell's LookController); absent where nobody provides it. */
  private owners: LookOwners | undefined;
  private unfollow: (() => void) | undefined;
  // the colour each wallpaper picture suggests, read once per picture (null: a grey picture, or one that cannot be read); absent while being read
  private readonly photoAccents = new Map<string, string | null>();
  /** The API client, for the photo's upload (spec 41, D9). */
  private api: PanelApi | undefined;
  constructor() {
    super();
    this.version = '';
    this.statistics = false;
    this.open = true;
    this.arrangeable = false;
    this.admin = false;
    this.screen = undefined;
    this.lookOnly = [];
    this.hideSensitive = false;
    this.diagnostics = undefined;
    this.shownDiagnostics = null;
    this.view = 'modules';
    this.askHouse = false;
    this.lookError = '';
    this.hexInvalid = false;
    this.uploading = false;
    new ContextConsumer(this, {context: apiContext, callback: api => (this.api = api)});
    new ContextConsumer(this, {context: lookOwnersContext, callback: owners => (this.owners = owners)});
    // The settings arrive by context when the popup connects, again at each reconnection; it follows them from then to its
    // disconnection, so one write, from here or from anywhere, is one render.
    new ContextConsumer(this, {
      context: settingsContext,
      subscribe: false,
      callback: source => {
        this.unfollow?.();
        this.source = source;
        this.unfollow = source.subscribe(() => this.requestUpdate());
      },
    });
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // a popup that closes starts over at the modules, as Control Center does
    if (changed.has('open') && !this.open) {
      this.view = 'modules';
      this.shownDiagnostics = null;
    }
  }

  protected override render() {
    const {t} = this.store.store;
    const {design} = this.settingsNow();
    const phone = this.appearance.value?.compact === true;
    // the foot of the popup: the version, and that the charts' history is kept fresh once it has loaded
    const foot = t(this.statistics ? 'settings.versionStatistics' : 'settings.version', {version: this.version});
    return html`<div class="cc" tabindex="-1" data-view=${this.view} @click=${this.onClick} @keydown=${this.onKey}>
      ${this.view === 'modules' ? this.renderModules(phone, design) : this.renderSubmenu(design)}
      <div class="ccfoot">
        <div class="ccv">${foot}</div>
        ${
          this.diagnostics
            ? html`<button type="button" class="ccdiag" data-diagnostics="1">${t('diagnostics.copy')}</button>`
            : nothing
        }
        ${this.shownDiagnostics === null ? nothing : this.diagnosticsBox(this.shownDiagnostics)}
      </div>
    </div>`;
  }

  // neither the share sheet nor the clipboard took the text (a plain http address has no clipboard): the text in a box, selected, to copy by hand
  private diagnosticsBox(text: string) {
    const {t} = this.store.store;
    return html`<label class="ccdiagbox"
      ><span>${t('diagnostics.select')}</span
      ><textarea
        readonly
        rows="8"
        spellcheck="false"
        data-diagnostics-text="1"
        .value=${text}
        @focus=${this.onSelectText}
      ></textarea>
    </label>`;
  }

  private readonly onSelectText = (e: Event): void => {
    (e.currentTarget as HTMLTextAreaElement).select();
  };

  // Copy diagnostics: shared on a phone or tablet that can, else copied with a toast, else shown to select
  private async copyDiagnostics(port: DiagnosticsPort): Promise<void> {
    const {t} = this.store.store;
    const text = port.text(this.version);
    const done = await deliverDiagnostics(text, port.out);
    // the popup closed while the share sheet or the clipboard was answering: it starts over, without the box
    if (!this.open) return;
    this.shownDiagnostics = done === 'shown' ? text : null;
    if (done === 'copied') this.dispatchEvent(new ToastEvent(t('diagnostics.copied')));
    if (done !== 'shown') return;
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLTextAreaElement>('[data-diagnostics-text]')?.focus();
  }

  // the modules: Appearance and Text size as pills, Sleep now and Design as round buttons, then the Glass (under Material, the Colour) module
  private renderModules(phone: boolean, design: string) {
    const {t} = this.store.store;
    const {theme, text} = this.settingsNow();
    const dark = this.appearance.value?.theme === 'dark';
    const material = design === 'material';
    const shown = t(dark ? 'settings.theme.dark' : 'settings.theme.light');
    const {darkFrom, darkTo} = this.settingsNow();
    // a rule says itself and what it shows now; a fixed theme is what it shows
    const summary =
      theme === 'auto'
        ? t('settings.theme.autoState', {state: shown})
        : theme === 'sun'
          ? t('settings.theme.sunState', {state: shown})
          : theme === 'times'
            ? t('settings.theme.timesState', {from: darkFrom, to: darkTo, state: shown})
            : shown;
    const textName = TEXT_STEP_NAMES[text];
    return html`${
        phone
          ? html`<div class="cch">
              <h2>${t('settings.title')}</h2>
              <button type="button" class="done" data-done="1">${t('settings.done')}</button>
            </div>`
          : nothing
      }
      ${this.lookModule()}
      <div class="ccm pill appearance">
        <button
          type="button"
          class="ccib"
          data-toggle-theme="1"
          data-on=${dark}
          aria-pressed=${dark}
          aria-label=${t('settings.theme.dark')}
          title=${t('settings.theme.dark')}
        >
          <span class="ccic">${ico(dark ? 'moon' : 'sun', 22)}</span>
        </button>
        <button type="button" class="cclb" data-open="appearance">
          <b>${t('settings.theme.title')}</b><small>${summary}</small>
        </button>
      </div>
      ${
        phone
          ? html`<button
              type="button"
              class="ccm sq"
              data-sleep="1"
              aria-label=${t('settings.sleepNow')}
              title=${t('settings.sleepNow')}
            >
              <span class="ccic">${ico('clock', 22)}</span
              ><span class="ccbl" aria-hidden="true">${t('settings.sleepNow')}</span>
            </button>`
          : nothing
      }
      <button
        type="button"
        class="ccm sq"
        data-open="design"
        aria-label=${t('settings.design.title')}
        title=${t('settings.design.title')}
      >
        <span class="ccic">${ico('palette', 22)}</span
        ><span class="ccbl" aria-hidden="true">${t('settings.design.title')}</span>
      </button>
      <button type="button" class="ccm pill textsize" data-open="text">
        <span class="ccic ccaa" aria-hidden="true">Aa</span>
        <span class="cclb"
          ><b>${t('settings.text.title')}</b><small>${t(textName ?? 'settings.text.auto')}</small></span
        >
      </button>
      ${
        this.arrangeable
          ? html`<button type="button" class="ccm pill editpage" data-edit="1">
              <span class="ccic">${ico('grip', 22)}</span>
              <span class="cclb"><b>${t('arrange.editPage')}</b></span>
            </button>`
          : nothing
      }
      ${
        this.admin
          ? html`<button type="button" class="ccm pill housesettings" data-house-settings="1">
              <span class="ccic">${ico('house', 22)}</span>
              <span class="cclb"><b>${t('houseSettings.open')}</b></span>
            </button>`
          : nothing
      }
      <button type="button" class="ccm pill whatsnew" data-whats-new="1">
        <span class="ccic">${ico('info', 22)}</span>
        <span class="cclb"><b>${t('whatsNew.open')}</b></span>
      </button>
      <button type="button" class="ccm pill showtour" data-tour="1">
        <span class="ccic">${ico('play', 22)}</span>
        <span class="cclb"><b>${t('tour.show')}</b></span>
      </button>
      ${
        this.store.store.isAdmin
          ? html`<button type="button" class="ccm pill people" data-open="people">
              <span class="ccic">${ico('walk', 22)}</span>
              <span class="cclb"><b>${t('settings.people.title')}</b></span>
            </button>`
          : nothing
      }
      <div class="ccm wide swatchmod">
        <button type="button" class="cgh" data-open="glass">
          <b>${t(material ? 'settings.seed.title' : 'settings.glass.title')}</b>${ico('chev', 18)}
        </button>
        ${this.swatchGroup(material, true)} ${material ? nothing : this.transparencyRow()}
      </div>
      ${phone ? this.nowPlayingRow() : this.screenModule()}`;
  }

  // Whose the look is (spec 41, ADR 0050): "Only on this screen", a switch, with the line under it saying which is in force; then "Use the house's look", which
  // drops the person's own (there is nothing to drop when they have none), and for an admin "Use this as the house's look", which asks first
  private lookModule() {
    const {t, isAdmin} = this.store.store;
    const device = this.settingsNow().scope === 'device';
    const owners = this.owners;
    return html`<div class="ccm wide row scope">
        <span class="ccic">${ico(device ? 'tv' : 'walk', 22)}</span>
        <span class="ccrt"
          ><b>${t('settings.scope.title')}</b
          ><small>${t(device ? 'settings.scope.device' : 'settings.scope.person')}</small></span
        >
        <hp-switch
          local
          data-look="scope"
          .checked=${device}
          .label=${t('settings.scope.title')}
          @change=${this.onScope}
        ></hp-switch>
      </div>
      ${
        owners
          ? html`<div class="ccm wide list lookowners">
              <button type="button" class="ccopt" data-look="use-house" ?disabled=${!owners.personal()}>
                <span>${t('settings.look.useHouse')}</span>
              </button>
              ${
                isAdmin
                  ? html`<button type="button" class="ccopt" data-look="save-house">
                      <span>${t('settings.look.saveHouse')}</span>
                    </button>`
                  : nothing
              }
            </div>`
          : nothing
      }
      ${this.lookError ? html`<div class="ccnote" role="alert">${this.lookError}</div>` : nothing}
      ${
        isAdmin
          ? html`<hp-dialog
              .open=${this.askHouse}
              .heading=${t('settings.look.saveHouseTitle')}
              .line=${t('settings.look.saveHouseLine')}
              .confirmLabel=${t('settings.look.saveHouseConfirm')}
              .cancelLabel=${t('settings.look.cancel')}
              @dialog-confirm=${this.onSaveHouse}
              @dialog-cancel=${this.onCancelHouse}
            ></hp-dialog>`
          : nothing
      }`;
  }

  // This screen, a tablet's: a pill that opens its submenu, saying how soon the screen sleeps and how, and the line under it that these are the device's alone
  private screenModule() {
    const {t} = this.store.store;
    const {sleepAfter, asleep} = this.settingsNow();
    const state =
      sleepAfter === 'never'
        ? t('settings.screen.stateNever')
        : t('settings.screen.state', {after: this.afterName(sleepAfter), asleep: t(ASLEEP_NAMES[asleep])});
    return html`<button type="button" class="ccm pill screen" data-open="screen">
        <span class="ccic">${ico('clock', 22)}</span>
        <span class="cclb"><b>${t('settings.screen.title')}</b><small>${state}</small></span>
      </button>
      <div class="ccnote">${t('settings.screen.note')}</div>`;
  }

  // a delay's word: `5 min`, or Never
  private afterName(value: SleepAfter): string {
    const {t} = this.store.store;
    return value === 'never' ? t('settings.screen.never') : t('settings.screen.minutes', {minutes: value});
  }

  // Sleep now, then Sleep after and While asleep, each the kit's segmented control under its name
  private screenBody() {
    const {t} = this.store.store;
    const {sleepAfter, asleep} = this.settingsNow();
    const afters: SegOption[] = SLEEP_AFTER.map(value => ({value, label: this.afterName(value)}));
    const modes: SegOption[] = ASLEEP.map(value => ({value, label: t(ASLEEP_NAMES[value])}));
    return html`<button type="button" class="ccm pill sleepnow" data-sleep="1">
        <span class="ccic">${ico('clock', 22)}</span>
        <span class="cclb"><b>${t('settings.sleepNow')}</b></span>
      </button>
      <div class="ccv"><b>${t('settings.screen.sleepAfter')}</b></div>
      <div class="ccm wide segmod">
        <hp-seg
          local
          data-screen="sleepAfter"
          .options=${afters}
          .value=${sleepAfter}
          .label=${t('settings.screen.sleepAfter')}
          .moreLabel=${t('settings.screen.more')}
          .selectedText=${(after: string) => t('common.modeSelected', {mode: after})}
          @change=${this.onSleepAfter}
        ></hp-seg>
      </div>
      <div class="ccv"><b>${t('settings.screen.asleep')}</b></div>
      <div class="ccm wide segmod">
        <hp-seg
          local
          data-screen="asleep"
          .options=${modes}
          .value=${asleep}
          .label=${t('settings.screen.asleep')}
          @change=${this.onAsleep}
        ></hp-seg>
      </div>
      ${this.nowPlayingRow()} ${this.nightGroup()} ${this.wakeGroup()} ${this.openOnGroup()} ${this.kioskGroup()}
      <div class="ccnote">${t('settings.screen.note')}</div>`;
  }

  // Now Playing on the idle clock (spec 47): the idle screen shows the cover while music plays; this device's choice, off until turned on
  private nowPlayingRow() {
    const {t} = this.store.store;
    return html`<div class="ccm wide row nowplaying">
      <span class="ccic">${ico('spk', 22)}</span>
      <span class="ccrt"><b>${t('settings.nowPlaying')}</b><small>${t('settings.nowPlaying.caption')}</small></span>
      <hp-switch
        local
        data-screen="nowPlaying"
        .checked=${this.settingsNow().nowPlaying === 'on'}
        .label=${t('settings.nowPlaying')}
        @change=${this.onNowPlaying}
      ></hp-switch>
    </div>`;
  }

  // Night: a switch, and while it is on the window's two ends as native time fields
  private nightGroup() {
    const {t} = this.store.store;
    const {nightFrom, nightTo} = this.settingsNow();
    const on = nightFrom !== '' && nightTo !== '';
    const field = (end: 'nightFrom' | 'nightTo', value: string) =>
      html`<label class="cctime"
        ><span>${t(`settings.screen.${end}`)}</span
        ><input type="time" data-night=${end} .value=${live(value)} @change=${this.onNightTime}
      /></label>`;
    return html`<div class="ccm wide row night">
        <span class="ccic">${ico('moon', 22)}</span>
        <span class="ccrt"><b>${t('settings.screen.night')}</b><small>${t('settings.screen.nightLine')}</small></span>
        <hp-switch
          local
          data-screen="night"
          .checked=${on}
          .label=${t('settings.screen.night')}
          @change=${this.onNight}
        ></hp-switch>
      </div>
      ${on ? html`<div class="ccm wide times">${field('nightFrom', nightFrom)}${field('nightTo', nightTo)}</div>` : nothing}`;
  }

  // Wake when someone is near: the house's presence sensors, by room in the order of the rooms' names (none last), a check box each; or the line that there is none
  private wakeGroup() {
    const {t, names, hass, language} = this.store.store;
    const {wakeOn} = this.settingsNow();
    const sensors = hass ? presenceSensors(hass.states, registriesOf(hass)) : [];
    const rooms = new Map<string, string[]>();
    for (const {id, area} of sensors) rooms.set(area, [...(rooms.get(area) ?? []), id]);
    const byName = (a: string, b: string) => a.localeCompare(b, language);
    const groups = [...rooms]
      .map(([area, ids]) => ({
        area,
        name: area ? names.name(area) : t('settings.screen.noRoom'),
        ids: ids.map(id => ({id, name: names.name(id)})).sort((a, b) => byName(a.name, b.name)),
      }))
      .sort((a, b) => (!a.area !== !b.area ? (a.area ? -1 : 1) : byName(a.name, b.name)));
    return html`<div class="ccv"><b>${t('settings.screen.wakeOn')}</b></div>
      <div class="ccm wide list wake" role="group" aria-label=${t('settings.screen.wakeOn')}>
        ${
          groups.length === 0
            ? html`<div class="ccempty">${t('settings.screen.noSensor')}</div>`
            : groups.map(
                group =>
                  html`<div class="ccroom">${group.name}</div>
                    ${group.ids.map(
                      ({id, name}) =>
                        html`<label class="ccchk"
                          ><input
                            type="checkbox"
                            data-wake=${id}
                            .checked=${live(wakeOn.includes(id))}
                            @change=${this.onWake}
                          /><span>${name}</span></label
                        >`,
                    )}`,
              )
        }
      </div>
      <div class="ccv">${t('settings.screen.noCamera')}</div>`;
  }

  // Open on: Last used, then the dock's rows, then the rooms under their heading, in a native select; a key that no longer exists is Home, as the shell shows it
  private openOnGroup() {
    const {t} = this.store.store;
    const {openOn} = this.settingsNow();
    const choices = this.screen?.openOn ?? [];
    const chosen = openOn === 'last' || choices.some(c => c.key === openOn) ? openOn : 'home';
    const option = (key: string, name: string) =>
      html`<option value=${key} ?selected=${key === chosen}>${name}</option>`;
    const rooms = choices.filter(c => c.room);
    return html`<div class="ccm wide row openon">
      <span class="ccic">${ico('house', 22)}</span>
      <label class="ccrt" for="openon"
        ><b>${t('settings.screen.openOn')}</b><small>${t('settings.screen.openOnLine')}</small></label
      >
      <select id="openon" data-screen="openOn" .value=${live(chosen)} @change=${this.onOpenOn}>
        ${option('last', t('settings.screen.last'))} ${choices.filter(c => !c.room).map(c => option(c.key, c.name))}
        ${
          rooms.length > 0
            ? html`<optgroup label=${t('nav.rooms')}>${rooms.map(c => option(c.key, c.name))}</optgroup>`
            : nothing
        }
      </select>
    </div>`;
  }

  // Kiosk: a switch, and while it is on the two lines of what it does here: the sidebar hidden, and the screen kept awake or why it cannot be
  private kioskGroup() {
    const {t} = this.store.store;
    const on = this.settingsNow().kiosk === 'on';
    const awake = this.screen?.kiosk.awake;
    const awakeLine =
      awake === 'held' ? 'settings.screen.awake' : awake === 'unavailable' ? 'settings.screen.cannotAwake' : null;
    return html`<div class="ccm wide row kiosk">
        <span class="ccic">${ico('tv', 22)}</span>
        <span class="ccrt"><b>${t('settings.screen.kiosk')}</b><small>${t('settings.screen.kioskLine')}</small></span>
        <hp-switch
          local
          data-screen="kiosk"
          .checked=${on}
          .label=${t('settings.screen.kiosk')}
          @change=${this.onKiosk}
        ></hp-switch>
      </div>
      ${
        on
          ? html`<div class="ccnote kioskstate">
              <div data-kiosk="sidebar">${t('settings.screen.sidebarHidden')}</div>
              ${awakeLine ? html`<div data-kiosk="awake">${t(awakeLine)}</div>` : nothing}
            </div>`
          : nothing
      }`;
  }

  // a submenu replaces the modules inside the popup, with a back chevron and its title
  private renderSubmenu(design: string) {
    const {t} = this.store.store;
    const material = design === 'material';
    const view = this.view as Exclude<View, 'modules'>;
    const titles: Record<Exclude<View, 'modules'>, MessageKey> = {
      appearance: 'settings.theme.title',
      text: 'settings.text.title',
      design: 'settings.design.title',
      glass: material ? 'settings.seed.title' : 'settings.glass.title',
      screen: 'settings.screen.title',
      people: 'settings.people.title',
    };
    const body =
      view === 'appearance'
        ? this.appearanceBody()
        : view === 'text'
          ? this.textBody()
          : view === 'design'
            ? this.designBody(design)
            : view === 'screen'
              ? this.screenBody()
              : view === 'people'
                ? html`<hp-people-settings
                    .lookOnly=${this.lookOnly}
                    .hideSensitive=${this.hideSensitive}
                  ></hp-people-settings>`
                : this.glassBody(material);
    return html`<div class="cch sub">
        <button type="button" class="ccback" data-back="1" aria-label=${t('settings.back')}>${ico('chevl', 22)}</button>
        <h2>${t(titles[view])}</h2>
      </div>
      ${body}`;
  }

  // Auto, as a row of its own: a round icon, the word, what it means, and the kit's switch
  private autoRow(checked: boolean, onChange: (e: CustomEvent<SwitchChangeDetail>) => void) {
    const {t} = this.store.store;
    return html`<div class="ccm wide row">
      <span class="ccic">${ico('sunauto', 22)}</span>
      <span class="ccrt"><b>${t('settings.theme.auto')}</b><small>${t('settings.theme.autoCaption')}</small></span>
      <hp-switch local .checked=${checked} .label=${t('settings.theme.auto')} @change=${onChange}></hp-switch>
    </div>`;
  }

  // The five themes, and on a tablet under Liquid Glass the Navigation group: where the dock sits (a phone keeps its bar, Material its rail, so neither draws the choice)
  private appearanceBody() {
    const {theme, design, dock} = this.settingsNow();
    const compact = this.appearance.value?.compact === true;
    return html`${this.themeGroup(theme)}${dockChoosable(design, compact) ? this.dockGroup(dock) : nothing}`;
  }

  // Light, Dark, Auto (the device's), Sunset to sunrise and Between two times (spec 41, D7), a check on the one chosen as the Design submenu;
  // Between two times shows its two ends as native time fields, From and To, in Home Assistant's time zone
  private themeGroup(theme: string) {
    const {t} = this.store.store;
    const {darkFrom, darkTo} = this.settingsNow();
    const field = (end: 'darkFrom' | 'darkTo', value: string) =>
      html`<label class="cctime"
        ><span>${t(end === 'darkFrom' ? 'settings.theme.from' : 'settings.theme.to')}</span
        ><input type="time" data-dark=${end} .value=${live(value)} @change=${this.onDarkTime}
      /></label>`;
    return html`<div class="ccm wide list themes" role="group" aria-label=${t('settings.theme.title')}>
        ${THEMES.map(
          ([value, key, caption]) =>
            html`<button type="button" class="ccopt" aria-pressed=${value === theme} data-theme-set=${value}>
              <span class="ccot"><span>${t(key)}</span>${caption ? html`<small>${t(caption)}</small>` : nothing}</span
              ><span class="cck">${value === theme ? ico('check', 20) : nothing}</span>
            </button>`,
        )}
      </div>
      ${
        theme === 'times'
          ? html`<div class="ccm wide times darktimes">${field('darkFrom', darkFrom)}${field('darkTo', darkTo)}</div>`
          : nothing
      }`;
  }

  // At the bottom, on the side, or on the side with names: a check on the one chosen, as the Design and Blur submenus
  private dockGroup(dock: string) {
    const {t} = this.store.store;
    return html`<div class="ccv"><b>${t('settings.dock.title')}</b></div>
      <div class="ccm wide list" role="group" aria-label=${t('settings.dock.title')}>
        ${DOCKS.map(
          value =>
            html`<button type="button" class="ccopt" aria-pressed=${value === dock} data-dock-set=${value}>
              <span>${t(DOCK_NAMES[value])}</span
              ><span class="cck">${value === dock ? ico('check', 20) : nothing}</span>
            </button>`,
        )}
      </div>`;
  }

  // a stepped slider like macOS's: one step per text size above Auto, its end labels, and Auto beneath, which dims it and takes it out of play
  private textBody() {
    const {t} = this.store.store;
    const {text} = this.settingsNow();
    const auto = text === 'auto';
    const step = stepOfText(text, this.appearance.value?.textScale ?? 1);
    const last = TEXT_STEPS.length - 1;
    const name = t(TEXT_STEP_NAMES[TEXT_STEPS[step]]);
    return html`<div class="ccm wide steps" data-off=${auto}>
        <hp-slider
          class="stepslider"
          .value=${step}
          .max=${last}
          .detents=${'step'}
          .markers=${TEXT_STEP_MARKERS}
          .label=${t('settings.text.title')}
          .valueText=${name}
          ?disabled=${auto}
          @slider-input=${this.onTextStep}
        ></hp-slider>
        <div class="stepends"><span>${t('settings.text.smaller')}</span><span>${t('settings.text.maximum')}</span></div>
      </div>
      ${this.autoRow(auto, this.onAutoText)}`;
  }

  private designBody(design: string) {
    const {t} = this.store.store;
    return html`<div class="ccm wide list" role="group" aria-label=${t('settings.design.title')}>
      ${DESIGNS.map(
        ([value, key]) =>
          html`<button type="button" class="ccopt" aria-pressed=${value === design} data-design-set=${value}>
            <span>${t(key)}</span><span class="cck">${value === design ? ico('check', 20) : nothing}</span>
          </button>`,
      )}
    </div>`;
  }

  // everything the Glass module holds, as large as it goes: the named swatches, the slider and Transparent cards; under Material the seeds
  private glassBody(material: boolean) {
    const {t} = this.store.store;
    const {cards, blur} = this.settingsNow();
    return html`<div class="ccm wide swatchmod full">
        ${this.swatchGroup(material, false)} ${material ? nothing : this.photoRow()}
        ${
          material
            ? nothing
            : html`${this.transparencyRow()}
                <div class="gcrow">
                  <span>${t('settings.glassCards')}</span>
                  <hp-switch
                    local
                    .checked=${cards === 'glass'}
                    .label=${t('settings.glassCards')}
                    @change=${this.onCards}
                  ></hp-switch>
                </div>`
        }
      </div>
      ${this.accentGroup(material)} ${material ? nothing : this.blurGroup(blur)}`;
  }

  // Your colour (spec 41, D8): the native picker and its hex value, the panel's own, and From the photo when the wallpaper is a picture with a colour.
  // Under Material it is drawn when Custom is the seed; under Liquid Glass always, with a line when the colour was moved to stay readable.
  private accentGroup(material: boolean) {
    const {t} = this.store.store;
    const {accent, seed} = this.settingsNow();
    if (material && seed !== 'custom') return nothing;
    const dark = this.appearance.value?.theme === 'dark';
    const shown = accent || SEEDS.house;
    const adjusted = !material && accent !== '' && safeAccent(accent, dark).adjusted;
    const photo = this.suggested();
    return html`<div class="ccv"><b>${t('settings.accent.title')}</b></div>
      <div class="ccm wide accentrow">
        <label class="accpick">
          <input type="color" data-accent-pick .value=${live(shown)} @change=${this.onAccentPick} />
          <span>${t('settings.accent.pick')}</span>
        </label>
        <label class="acchex">
          <span>${t('settings.accent.hex')}</span>
          <input
            type="text"
            data-accent-hex
            .value=${live(accent)}
            placeholder=${shown}
            maxlength="7"
            spellcheck="false"
            autocomplete="off"
            aria-invalid=${this.hexInvalid ? 'true' : 'false'}
            @change=${this.onAccentHex}
          />
        </label>
        ${
          !material && accent !== ''
            ? html`<button type="button" class="ccopt" data-accent-default>${t('settings.accent.default')}</button>`
            : nothing
        }
        ${
          photo !== null && photo !== accent
            ? html`<button type="button" class="ccopt" data-accent-photo=${photo}>
                <span class="accdot" style=${`background:${photo}`}></span>${t('settings.accent.fromPhoto')}
              </button>`
            : nothing
        }
      </div>
      ${adjusted ? html`<div class="ccv accadj">${t('settings.accent.adjusted')}</div>` : nothing}`;
  }

  // Surface (spec 41, D6): Glass, Frosted or Paper, a check on the one chosen (as the Design submenu); with glass off there is no surface to choose, so the group is not drawn (settings.css)
  private blurGroup(blur: string) {
    const {t} = this.store.store;
    return html`<div class="ccv glassonly"><b>${t('settings.surface.title')}</b></div>
      <div class="ccm wide list glassonly" role="group" aria-label=${t('settings.surface.title')}>
        ${BLURS.map(
          value =>
            html`<button type="button" class="ccopt" aria-pressed=${value === blur} data-blur-set=${value}>
              <span>${t(BLUR_NAMES[value])}</span
              ><span class="cck">${value === blur ? ico('check', 20) : nothing}</span>
            </button>`,
        )}
      </div>
      <div class="ccv glassonly">${t('settings.surface.hint')}</div>`;
  }

  private transparencyRow() {
    const {t} = this.store.store;
    const {glassLevel} = this.settingsNow();
    return html`<div class="gtrow">
      <span>${t('settings.transparency.solid')}</span
      ><hp-slider
        .value=${glassLevel}
        .detents=${TRANSPARENCY_DETENT}
        .label=${t('settings.transparency')}
        .valueText=${`${glassLevel} %`}
        @slider-input=${this.onRange}
      ></hp-slider
      ><span>${t('settings.transparency.clear')}</span>
    </div>`;
  }

  // the glasses, or under Material the seeds: a radio group of swatches, one tab stop and the arrow keys; compact is the row inside the module
  private swatchGroup(material: boolean, compact: boolean) {
    const {t} = this.store.store;
    const {seed} = this.settingsNow();
    const cls = `swatches${material ? ' seeds' : ''}${compact ? ' compact' : ''}`;
    if (material) {
      const dark = this.appearance.value?.theme === 'dark';
      const contrast = this.appearance.value?.moreContrast ? 1 : 0;
      // one tab stop in the group (the chosen swatch), the arrow keys move within it, as in the kit's <hp-seg>
      const {accent} = this.settingsNow();
      const stop = tabStop(SEED_CHOICES.map(id => ({checked: id === seed})));
      return html`<div class=${cls} role="radiogroup" aria-label=${t('settings.seed.title')} @keydown=${this.onSeedKey}>
        ${SEED_CHOICES.map((id, index) => {
          const [primary, container, secondary, card] = seedSwatch(seedHex(id, accent || null), dark, contrast);
          return html`<button
            type="button"
            class="sw seed"
            role="radio"
            aria-checked=${id === seed}
            tabindex=${index === stop ? 0 : -1}
            data-seed=${id}
            style=${`--s0:${primary};--s1:${container};--s2:${secondary};--s3:${card}`}
          >
            <span class="swc" aria-hidden="true">${id === seed ? ico('check', compact ? 16 : 22) : nothing}</span>
            <span class=${compact ? 'sr' : 'swn'}>${t(SEED_NAMES[id])}</span>
          </button>`;
        })}
      </div>`;
    }
    const glasses = this.glasses();
    const chosen = this.glassChosen();
    const {house} = this.store.store.config;
    const picture = house?.day ?? house?.night;
    const stop = tabStop(glasses.map(([value]) => ({checked: value === chosen})));
    return html`<div
      class=${cls}
      role="radiogroup"
      aria-label=${t('settings.glass.title')}
      style=${`--sw-n:${glasses.length}`}
      @keydown=${this.onGlassKey}
    >
      ${glasses.map(
        ([value, key], index) =>
          html`<button
            type="button"
            class="sw"
            role="radio"
            aria-checked=${value === chosen}
            tabindex=${index === stop ? 0 : -1}
            data-gl=${value}
            style=${ifDefined(value === 'house' && picture ? `--sw:${cssUrl(new URL(picture, document.baseURI).href)} center / cover` : undefined)}
          >
            <span class="swc" aria-hidden="true">${value === chosen ? ico('check', compact ? 16 : 18) : nothing}</span>
            <span class=${compact ? 'sr' : 'swn'}>${t(key)}</span>
          </button>`,
      )}
    </div>`;
  }

  // the glasses the popup offers: House among them when the config has a house picture to be the wallpaper
  private glasses(): readonly (readonly [string, MessageKey])[] {
    const {house, wallpaper} = this.store.store.config;
    if (!houseOffered(house, wallpaper)) return GLASSES;
    const [none, ...rest] = GLASSES;
    return none ? [none, HOUSE, ...rest] : GLASSES;
  }

  // the swatch that is checked: House while the house picture is the wallpaper (chosen, or nothing chosen yet), else the Glass setting's
  private glassChosen(): string {
    const {glass, wallpaperChoice: wallpaper} = this.settingsNow();
    if (photoId(wallpaper) !== null) return wallpaper;
    const {house, wallpaper: role} = this.store.store.config;
    return houseOffered(house, role) && wallpaper !== 'glass' && glass !== 'none' ? 'house' : glass;
  }

  // House keeps the Glass choice under the picture (Dawn when glass was off, since the picture needs glass); any other swatch is the Glass choice, over the picture
  private chooseGlass(value: string): void {
    const {source} = this;
    if (!source) return;
    if (value === 'house') {
      if (source.get().glass === 'none') source.set('glass', 'dawn');
      source.set('wallpaperChoice', 'house');
      return;
    }
    source.set('glass', value);
    source.set('wallpaperChoice', 'glass');
  }

  // Your own photo (spec 41, D9): Choose a photo, a button over a hidden file field; the photo in force as a thumbnail with Remove; and where uploads are kept
  private photoRow() {
    const {t} = this.store.store;
    const id = photoId(this.settingsNow().wallpaperChoice);
    return html`<div class="photorow">
      ${
        id === null
          ? nothing
          : html`<span
                class="photothumb"
                role="img"
                aria-label=${t('settings.photo.yours')}
                style=${`--sw:${cssUrl(new URL(photoUrl(id, 256), document.baseURI).href)} center / cover`}
                ><span class="swc" aria-hidden="true">${ico('check', 18)}</span></span
              >
              <button type="button" class="ccopt photoremove" data-photo-remove>${t('settings.photo.remove')}</button>`
      }
      <button
        type="button"
        class="ccopt photochoose"
        data-photo-choose
        ?disabled=${this.uploading}
        aria-busy=${this.uploading ? 'true' : 'false'}
      >
        ${ico('plus', 18)}<span>${t(this.uploading ? 'settings.photo.uploading' : 'settings.photo.choose')}</span>
      </button>
      <input
        type="file"
        accept="image/*"
        hidden
        tabindex="-1"
        aria-hidden="true"
        data-photo-file
        @change=${this.onPhotoFile}
      />
      <div class="ccv photonote">${t('settings.photo.kept')}</div>
    </div>`;
  }

  // a file chosen: brought down to 2560 px and re-encoded, uploaded, then the wallpaper (glass on, Dawn under it, as House does); a file that is not a picture or an upload
  // Home Assistant refuses says so in a toast and changes nothing
  private readonly onPhotoFile = async (e: Event): Promise<void> => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const {source, api} = this;
    if (!file || !source || !api || this.uploading) return;
    const {t} = this.store.store;
    this.uploading = true;
    try {
      const photo = await downscalePhoto(file);
      if (!photo) {
        this.dispatchEvent(new ToastEvent(t('settings.photo.notPicture')));
        return;
      }
      const {id} = await api.uploadImage(photo);
      if (source.get().glass === 'none') source.set('glass', 'dawn');
      source.set('wallpaperChoice', `image:${id}`);
    } catch (error) {
      this.dispatchEvent(new ToastEvent(t('settings.photo.notUploaded', {reason: rejectionReason(error)})));
    } finally {
      this.uploading = false;
    }
  };

  private settingsNow() {
    if (!this.source) throw new Error('SettingsPopup: the settings arrive by context when the popup connects.');
    return this.source.get();
  }

  // Into a submenu, or back to the modules: focus follows, into the submenu (its back chevron) and back to the module that opened it.
  private go(view: View, opener?: string): void {
    this.view = view;
    void this.updateComplete.then(() => {
      const target = view === 'modules' ? `[data-open="${opener}"]` : '[data-back]';
      this.renderRoot.querySelector<HTMLElement>(target)?.focus();
    });
  }

  // the module that opened the submenu, which the way back returns to: the submenu's own name is the module's `data-open`
  private opener(): string {
    return this.view;
  }

  // Escape in a submenu goes back to the modules and stops there; in the modules it passes on, and the shell closes the popup
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || this.view === 'modules') return;
    e.stopPropagation();
    this.go('modules', this.opener());
  };

  // Only on this screen: the shell's LookController copies the look in force into the browser first, so nothing moves on screen
  private readonly onScope = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.source?.set('scope', e.detail.checked ? 'device' : 'person');
  };

  // a change of the look's owner: the line under the buttons says why it was not saved, until the next one
  private lookSave(save: Promise<void> | undefined): void {
    this.lookError = '';
    save?.then(
      () => this.requestUpdate(),
      (error: unknown) => {
        this.lookError = this.store.store.t('settings.look.notSaved', {reason: rejectionReason(error)});
      },
    );
  }

  private readonly onSaveHouse = (): void => {
    this.askHouse = false;
    this.lookSave(this.owners?.saveAsHouse());
  };

  private readonly onCancelHouse = (): void => {
    this.askHouse = false;
  };

  // a theme: Between two times starts from 20:00 to 07:00 when no hours were chosen yet (spec 41, D7)
  private chooseTheme(theme: string): void {
    const {source} = this;
    if (!source) return;
    if (theme === 'times') {
      const {darkFrom, darkTo} = source.get();
      if (!darkFrom || !darkTo) {
        source.set('darkFrom', DARK_DEFAULT.darkFrom);
        source.set('darkTo', DARK_DEFAULT.darkTo);
      }
    }
    source.set('theme', theme);
  }

  // a time field emptied is not a choice: the end stays as it was, and the field draws it back
  private readonly onDarkTime = (e: Event): void => {
    const input = e.target as HTMLInputElement;
    const end = input.dataset.dark === 'darkTo' ? 'darkTo' : 'darkFrom';
    const value = parseTime(input.value);
    if (value) this.source?.set(end, value);
    else this.requestUpdate();
  };

  // the Auto switch writes what the decision says; the popup draws it back from the settings
  private readonly onAutoText = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.source?.set('text', textAfterAuto(e.detail.checked, this.appearance.value?.textScale ?? 1));
  };

  // This screen's two choices: the setting is written, the shell's idle timer follows Sleep after at once, and the popup draws it back
  private readonly onSleepAfter = (e: CustomEvent<SegChangeDetail>): void => {
    this.source?.set('sleepAfter', parseSleepAfter(e.detail.value));
  };

  private readonly onAsleep = (e: CustomEvent<SegChangeDetail>): void => {
    this.source?.set('asleep', parseAsleep(e.detail.value));
  };

  // Night on is 22:00 to 07:00, off is no window; the shell's night timer follows the settings
  private readonly onNight = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    const {nightFrom, nightTo} = e.detail.checked ? NIGHT_DEFAULT : {nightFrom: '', nightTo: ''};
    this.source?.set('nightFrom', nightFrom);
    this.source?.set('nightTo', nightTo);
  };

  // Open on: the page this screen shows when it loads or wakes
  private readonly onOpenOn = (e: Event): void => {
    this.source?.set('openOn', parseOpenOn((e.target as HTMLSelectElement).value));
  };

  // Kiosk: the setting is written, and the shell hides or gives back the sidebar and takes or lets go the wake lock
  private readonly onKiosk = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.source?.set('kiosk', e.detail.checked ? 'on' : 'off');
  };

  // Now Playing on the idle clock: the setting is written, and the shell hands the idle screen the new choice
  private readonly onNowPlaying = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.source?.set('nowPlaying', e.detail.checked ? 'on' : 'off');
  };

  // a time field emptied is not a choice: the end stays as it was, and the field draws it back
  private readonly onNightTime = (e: Event): void => {
    const input = e.target as HTMLInputElement;
    const end = input.dataset.night === 'nightTo' ? 'nightTo' : 'nightFrom';
    const value = parseTime(input.value);
    if (value) this.source?.set(end, value);
    else this.requestUpdate();
  };

  // a check box: the list is written with the sensor added or taken out, and without any sensor the house no longer offers
  private readonly onWake = (e: Event): void => {
    const input = e.target as HTMLInputElement;
    const {hass} = this.store.store;
    const id = input.dataset.wake;
    if (!this.source || !hass || !id) return;
    const offered = presenceSensors(hass.states, registriesOf(hass)).map(sensor => sensor.id);
    this.source.set('wakeOn', wakeOnAfter(this.source.get().wakeOn, id, input.checked, offered));
  };

  // the slider's position is a step; the setting is the text size the step names, so the stored values are the ones they always were
  private readonly onTextStep = (e: CustomEvent<SliderDetail>): void => {
    this.source?.set('text', textAtStep(Number(e.detail.value)));
  };

  // One listener for the modules, the submenus and the swatches, as the class had: the button says what it asks in a data attribute.
  private readonly onClick = (e: Event): void => {
    const target = e.target as Element;
    const {source} = this;
    if (!source) return;
    if (target.closest('[data-sleep]')) {
      this.dispatchEvent(new CustomEvent('sleep-now', {bubbles: true, composed: true}));
      return;
    }
    if (target.closest('[data-edit]')) {
      this.dispatchEvent(new CustomEvent('edit-page', {bubbles: true, composed: true}));
      return;
    }
    if (target.closest('[data-house-settings]')) {
      this.dispatchEvent(new SheetRequestEvent(HOUSE_SETTINGS_SHEET));
      return;
    }
    if (target.closest('[data-tour]')) {
      this.dispatchEvent(new CustomEvent('show-tour', {bubbles: true, composed: true}));
      return;
    }
    if (target.closest('[data-whats-new]')) {
      this.dispatchEvent(new SheetRequestEvent(WHATS_NEW_SHEET));
      return;
    }
    // Choose a photo opens the browser's file picker; Remove gives the wallpaper back to what it is with nothing chosen (the upload stays in Home Assistant)
    if (target.closest('[data-photo-choose]')) {
      this.renderRoot.querySelector<HTMLInputElement>('[data-photo-file]')?.click();
      return;
    }
    if (target.closest('[data-photo-remove]')) {
      source.set('wallpaperChoice', '');
      return;
    }
    const look = target.closest<HTMLElement>('[data-look]')?.dataset.look;
    if (look === 'use-house') {
      this.lookSave(this.owners?.useHouse());
      return;
    }
    if (look === 'save-house') {
      this.askHouse = true;
      return;
    }
    if (target.closest('[data-diagnostics]')) {
      if (this.diagnostics) void this.copyDiagnostics(this.diagnostics);
      return;
    }
    if (target.closest('[data-done]')) {
      this.dispatchEvent(new CustomEvent('settings-close', {bubbles: true, composed: true}));
      return;
    }
    const open = target.closest<HTMLElement>('[data-open]')?.dataset.open;
    if (open !== undefined) {
      this.go(open as View);
      return;
    }
    if (target.closest('[data-back]')) {
      this.go('modules', this.opener());
      return;
    }
    if (target.closest('[data-toggle-theme]')) {
      const {theme} = source.get();
      source.set('theme', toggleAppearance(theme, this.appearance.value?.theme === 'dark'));
      return;
    }
    // choosing a design closes its submenu: the panel redraws itself in the design chosen
    const design = target.closest<HTMLElement>('[data-design-set]')?.dataset.designSet;
    if (design !== undefined) {
      source.set('design', design);
      this.go('modules', 'design');
      return;
    }
    const theme = target.closest<HTMLElement>('[data-theme-set]')?.dataset.themeSet;
    if (theme !== undefined) {
      this.chooseTheme(theme);
      return;
    }
    const dock = target.closest<HTMLElement>('[data-dock-set]')?.dataset.dockSet;
    if (dock !== undefined) {
      source.set('dock', parseDock(dock));
      return;
    }
    const blur = target.closest<HTMLElement>('[data-blur-set]')?.dataset.blurSet;
    if (blur !== undefined) {
      source.set('blur', blur);
      return;
    }
    if (target.closest('[data-accent-default]')) {
      source.set('accent', '');
      return;
    }
    const photo = target.closest<HTMLElement>('[data-accent-photo]')?.dataset.accentPhoto;
    if (photo !== undefined) {
      this.chooseAccent(photo);
      return;
    }
    const glass = target.closest<HTMLElement>('[data-gl]')?.dataset.gl;
    const seed = target.closest<HTMLElement>('[data-seed]')?.dataset.seed;
    if (glass !== undefined) this.chooseGlass(glass);
    else if (seed !== undefined) this.chooseSeed(seed);
  };

  // an arrow, Home or End moves the choice and the focus together, as a native radio group does (the keys are seg-keys.ts's)
  private readonly onGlassKey = (e: KeyboardEvent): void =>
    this.moveSwatch(
      e,
      'glass',
      this.glasses().map(([value]) => value),
    );

  // the seeds are the same kind of group, with the same keys, over their own table
  private readonly onSeedKey = (e: KeyboardEvent): void => this.moveSwatch(e, 'seed', SEED_CHOICES);

  private moveSwatch(e: KeyboardEvent, key: 'glass' | 'seed', values: readonly string[]): void {
    const {source} = this;
    const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button')];
    const from = buttons.findIndex(button => button === this.shadowRoot?.activeElement);
    const to = moveTo(
      values.map(() => ({})),
      Math.max(from, 0),
      e.key,
    );
    if (!source || to === null) return;
    e.preventDefault();
    buttons[to]?.focus();
    const value = values[to];
    if (value === undefined) return;
    if (key === 'glass') this.chooseGlass(value);
    else this.chooseSeed(value);
  }

  // a seed; Custom with no colour of the person's yet starts from House's, so the scheme does not change at that moment
  private chooseSeed(value: string): void {
    const {source} = this;
    if (!source) return;
    if (value === 'custom' && source.get().accent === '') source.set('accent', SEEDS.house);
    source.set('seed', value);
  }

  // the person's colour, from the picker, the hex field or the photo; under Material it is the seed from then on
  private chooseAccent(hex: string): void {
    const {source} = this;
    if (!source) return;
    this.hexInvalid = false;
    source.set('accent', hex.toLowerCase());
    if (source.get().design === 'material') source.set('seed', 'custom');
  }

  private readonly onAccentPick = (e: Event): void => this.chooseAccent((e.target as HTMLInputElement).value);

  private readonly onAccentHex = (e: Event): void => {
    const typed = HEX_TYPED.exec((e.target as HTMLInputElement).value.trim());
    if (typed) this.chooseAccent(`#${typed[1]}`);
    else this.hexInvalid = true;
  };

  // the picture the wallpaper shows, when it is one (the house's): what From the photo reads
  private wallpaperPicture(): string | null {
    if (this.glassChosen() !== 'house') return null;
    const {house} = this.store.store.config;
    const dark = this.appearance.value?.theme === 'dark';
    const picture = (dark ? (house?.night ?? house?.day) : (house?.day ?? house?.night)) ?? null;
    return picture === null ? null : new URL(picture, document.baseURI).href;
  }

  // the colour the wallpaper's picture suggests: read once, the popup drawn again when it is known; null while unknown or for a grey picture
  private suggested(): string | null {
    const src = this.wallpaperPicture();
    if (src === null) return null;
    if (!this.photoAccents.has(src)) {
      this.photoAccents.set(src, null);
      void photoAccent(src).then(hex => {
        this.photoAccents.set(src, hex);
        if (hex !== null) this.requestUpdate();
      });
    }
    return this.photoAccents.get(src) ?? null;
  }

  // the switch tells what a tap asks for; the setting is written and the popup draws it back from the settings
  private readonly onCards = (e: CustomEvent<SwitchChangeDetail>): void => {
    e.stopPropagation();
    this.source?.set('cards', e.detail.checked ? 'glass' : 'solid');
  };

  private readonly onRange = (e: CustomEvent<SliderDetail>): void => {
    this.source?.set('glassLevel', Number(e.detail.value));
  };

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unfollow?.();
    this.unfollow = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-settings-popup': SettingsPopup;
  }
  interface HTMLElementEventMap {
    'sleep-now': CustomEvent<void>;
    'settings-close': CustomEvent<void>;
    'edit-page': CustomEvent<void>;
    'show-tour': CustomEvent<void>;
  }
}

if (!customElements.get('hp-settings-popup')) customElements.define('hp-settings-popup', SettingsPopup);
