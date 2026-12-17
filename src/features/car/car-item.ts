// <hp-car-item>: one item of the Car dashboard (spec 44): the car's hero card, the charger, the lock, the charging switch, the map of where it is parked, the tires, the odometer or the charging history, as the page grid's cell.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: the words and shapes are `carModel`'s, `carActions`' and `chargerControls`' (the same pure views the old pane's blocks were drawn from), placed
// with the kit's cards and tiles (`<hp-hero-card>`, `<hp-group-tile>` and `<hp-device-tile>`, `<hp-chart-card>`) and spec 43's controls (`<hp-seg>`). A store controller on `carIds` (ADR 0012), only while the page is on screen;
// the history card loads the Car's two windows through the panel's cache (`CarHistory`, ADR 0028). A tap on a tile or card asks the sheet host for its sheet (ADR 0021), which `<hp-car-pane>` draws: the part's trend first, then its controls
// (`sheets.ts`); a tile's quick action (the lock's and the charging switch's badge, the charger's amps) stays on the tile and runs a `Command` through the kit's `CommandRunner` (ADR 0023).
// Must not: read an entity but through `inputs.ts` (`carOf`), build a command by hand (commands.ts does), open a sheet itself (it asks), word a string the model does not, send an unlock or a start before its question, or keep a range.
import {ContextConsumer} from '@lit/context';
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {sum} from '../../providers/power-history.ts';
import {noonOf, temperatureFigure} from '../../core/i18n/format.ts';
import type {Command} from '../../core/commands.ts';
import type {StatisticsCache} from '../../core/statistics-cache.ts';
import {statisticsCacheContext} from '../../ui/contexts.ts';
import '../../ui/chart-card.ts'; // defines <hp-chart-card>
import type {Chip} from '../../ui/card-parts.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import type {Tone} from '../../ui/device-tile-view.ts';
import '../../ui/dialog.ts'; // defines <hp-dialog>
import {SheetRequestEvent} from '../../ui/events.ts';
import {figureCell} from '../../ui/figure-cell.ts';
import '../../ui/group-tile.ts'; // defines <hp-group-tile>
import '../../ui/hero-card.ts'; // defines <hp-hero-card>
import {ico, type IconName} from '../../ui/icons.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import '../../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail} from '../../ui/seg.ts';
import {common, glass} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';
import {carArt, carTop} from './car-art.ts';
import itemOwn from './car-item.element.css?inline';
import './car-map.ts'; // defines <hp-car-map>
import {chargeNowTap, lockCar, setAmps, toggleChargeNow, togglePause, unlockCar} from './commands.ts';
import {carActions, chargerControls, type ActionsView, type ChargerView} from './controls.ts';
import {partOf, type CarPart} from './dashboard.ts';
import {carIds} from './ids.ts';
import {carOf, type CarFeatureInputs} from './inputs.ts';
import {CarHistory, type CarHistoryHost} from './loader.ts';
import {
  carModel,
  chargeLine,
  monthCost,
  smallNumbers,
  thisCharge,
  whereOf,
  type CarViewModel,
  type Fact,
} from './model.ts';
import {DAILY_DAYS} from './history.ts';
import {socBar} from './soc-bar.ts';
import socBarCss from './soc-bar.css?inline';
import {DETAIL_SHEET, HISTORY_SHEET} from './sheets.ts';

/** The icon a fact of the hero card is a chip with. */
const FACT_ICON: Record<Fact['id'], IconName> = {
  plug: 'bolt',
  doors: 'door',
  windows: 'door',
  hood: 'door',
  lock: 'lock',
  alarm: 'shield',
  gear: 'car',
};

/** The history card's bars: one part a day, in the car's own colour (the Energy pane's EV load colour). */
const BAR_COLORS = ['var(--c-ev)'] as const;

/** A tile's words and look, which `<hp-group-tile>` and `<hp-device-tile>` both take. */
interface TileModel {
  name: string;
  kind?: string;
  state: string;
  line?: string;
  icon: IconName;
  tone: Tone;
  active?: boolean;
  attention?: boolean;
  washed?: boolean;
}

/** A tile's quick action, the badge's: its name for a screen reader and what it does. */
interface Quick {
  label: string;
  run(): void;
}

export class CarItemElement extends LitElement {
  static override properties = {
    which: {},
    active: {type: Boolean},
    asking: {state: true},
    imageFailed: {state: true},
  };
  /** Which part of the page this cell is. */
  declare which: CarPart;
  /** The page is on screen: a hidden one listens to no entity, asks for no history and keeps what it drew. */
  declare active: boolean;
  /** The question on screen: the lock's badge asks before it unlocks, Charge now's before it charges during a Hilo challenge. */
  declare private asking: 'unlock' | 'chargeNow' | false;
  /** Ford's photo did not load: the drawn car stands in for it until the page goes. */
  declare private imageFailed: boolean;

  // The element's own rules, its `:host`, the kit's elements filling the cell, the tires' card and the charger's controls, are in car-item.element.css; the battery bar's are soc-bar.css.
  static override styles = [common, glass, unsafeCSS(forShadow(socBarCss)), unsafeCSS(forShadow(itemOwn))];

  private readonly storeController = new StoreController(this, {
    ids: store => carIds(store, carOf(store)?.ref ?? null),
  });
  // reflects the design, the theme and the glass onto the host, which car-item.element.css reads (`:host([design='material'])`, `:host([glass])`)
  private readonly appearance = new AppearanceConsumer(this);
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly overlay: Overlay = (key, current) => this.optimistic.read(key, current);
  private cache: StatisticsCache | undefined;
  private readonly history: CarHistory;
  private inputs: CarFeatureInputs | null = null;
  private view: CarViewModel | undefined;

  constructor() {
    super();
    this.which = 'hero';
    this.active = false;
    this.asking = false;
    this.imageFailed = false;
    // the panel's one cache is the shell's (ADR 0028); the consumer is made before the controller, so the cache is there when the controller's first update asks
    new ContextConsumer(this, {
      context: statisticsCacheContext,
      subscribe: false,
      callback: cache => {
        this.cache = cache;
      },
    });
    // only the charging history's card and "This charge" draw from the history: the others ask for none, whatever the page does
    const wanted = (): boolean => this.active && (this.which === 'history' || this.which === 'session');
    const settled = (): Promise<boolean> => this.updateComplete;
    const host: CarHistoryHost = {
      addController: controller => this.addController(controller),
      removeController: controller => this.removeController(controller),
      requestUpdate: () => this.requestUpdate(),
      get updateComplete() {
        return settled();
      },
      get active() {
        return wanted();
      },
    };
    this.history = new CarHistory(host, () => {
      const {store} = this.storeController;
      if (!this.cache) throw new Error('CarItem: the cache arrives when the item connects.');
      return {cache: this.cache, store, fmt: store.fmt};
    });
  }

  /** Liquid Glass: Material keeps the tile and the cards it had. */
  private get glass(): boolean {
    const design = this.appearance.value?.design;
    return design !== undefined && design !== 'material';
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    this.inputs = carOf(store);
    if (!this.inputs) {
      this.view = undefined;
      return;
    }
    const {t, fmt} = store;
    // the card's figures are the model's own: its summary, its status and its history row, from the history the page's card loaded
    this.view = carModel(this.inputs, this.which === 'history' || this.which === 'session' ? this.history.data : null, {
      t,
      fmt,
      allSessions: false,
      historyWindow: 'month',
      historyError: this.history.error,
    });
    // a question the model no longer asks must not come back later, unasked
    const asked = carActions(this.inputs, {t, fmt, overlay: this.overlay});
    if (this.asking === 'unlock' && !asked?.lock?.confirm) this.asking = false;
    if (this.asking === 'chargeNow' && !asked?.chargeNow?.confirm) this.asking = false;
  }

  protected override render() {
    const {inputs, view} = this;
    if (!inputs?.car || !view?.detail) return nothing;
    switch (this.which) {
      case 'hero':
        return this.renderHero(view);
      case 'charger':
        return this.renderCharger(inputs);
      case 'session':
        return this.renderSession(inputs);
      case 'numbers':
        return this.renderNumbers(inputs);
      case 'lock':
        return this.renderLock(inputs);
      case 'charging':
        return this.renderCharging(inputs);
      case 'chargeNow':
        return this.renderChargeNow();
      case 'map':
        return this.renderMap(inputs);
      case 'tires':
        return this.renderTires(view);
      case 'odometer':
        return this.renderOdometer(view);
      case 'history':
        return this.renderHistory(view);
    }
  }

  // the cell's size as the grid gave it, for the kit's cards that name a height of their own for a `row`
  private get size(): string {
    return this.dataset['size'] ?? 's';
  }

  private open(): void {
    const part = partOf(`car:${this.which}`);
    if (this.which === 'history') this.dispatchEvent(new SheetRequestEvent(HISTORY_SHEET));
    // the map is where the car is: it opens the car's own sheet, which holds the map too
    else this.dispatchEvent(new SheetRequestEvent(DETAIL_SHEET, {sel: part === 'map' ? 'hero' : part}));
  }

  private readonly onOpen = (e: Event): void => {
    e.stopPropagation();
    this.open();
  };

  // what a tap asks for shows at once (the overlay holds it, and the tile draws again) and the command is sent
  private ask(command: Command, held: unknown): void {
    void this.commands.runHolding(command, held);
  }

  private get actions(): ActionsView | null {
    const {inputs} = this;
    const {t, fmt} = this.storeController.store;
    return inputs ? carActions(inputs, {t, fmt, overlay: this.overlay}) : null;
  }

  private get charger(): ChargerView | null {
    const {inputs} = this;
    const {t, fmt} = this.storeController.store;
    return inputs ? chargerControls(inputs, {t, fmt, overlay: this.overlay}) : null;
  }

  // ---------- the hero ----------

  // the car: Ford's photograph (the drawn car where there is none or it did not load), the charge and the range, the line of what the charge is doing over the limit's bar, and the lock, the plug,
  // the doors, the windows and the cabin as chips (with anything else that needs a look), so the lock and the charging switch need no tile of their own (docs/car-dashboard-ideas-reddit-2026-12-03.md)
  private renderHero({detail, summary}: CarViewModel) {
    if (!detail || !this.inputs) return nothing;
    const {summary: block} = detail;
    const {t, fmt} = this.storeController.store;
    const car = this.inputs.car;
    const locked = car?.locked;
    // the doors and the windows are one chip while all is shut, and each its own (in the warning tone's words) when one is open
    const shut = block.facts.filter(fact => fact.id === 'doors' || fact.id === 'windows' || fact.id === 'hood');
    const allShut = shut.length > 0 && shut.every(fact => fact.tone !== 'warn');
    const shown = (fact: Fact): boolean =>
      fact.id === 'plug' || fact.id === 'lock' || (fact.tone === 'warn' && !(allShut && shut.includes(fact)));
    const order: Fact['id'][] = ['lock', 'plug', 'doors', 'windows', 'hood', 'alarm', 'gear'];
    const chips: Chip[] = block.facts
      .filter(shown)
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      .map(fact => ({
        icon: fact.id === 'lock' ? (locked ? 'lock' : 'unlock') : FACT_ICON[fact.id],
        // the plug's power is the line's, over the bar: the chip says only what the cable is doing
        text:
          fact.id === 'plug'
            ? t(car?.charging ? 'car.plug.charging' : car?.plugged ? 'car.plug.pluggedIn' : 'car.plug.unplugged')
            : fact.text,
      }));
    if (allShut) chips.splice(2, 0, {icon: 'door', text: t('car.chip.allShut')});
    if (car?.cabin !== null && car?.cabin !== undefined) {
      const degrees = `${temperatureFigure(fmt, car.cabin)}°`;
      chips.push({icon: 'therm', text: degrees, label: t('car.chip.cabin', {n: temperatureFigure(fmt, car.cabin)})});
    }
    const paused = this.actions?.pause?.paused ?? false;
    const line = chargeLine(this.inputs, paused, Date.now(), {t, fmt});
    return html`<hp-hero-card
      data-size=${this.size}
      .icon=${'car'}
      .tone=${block.charging ? 'car' : 'neutral'}
      .name=${summary.title}
      .figure=${block.charge}
      .unit=${'%'}
      .sub=${block.range}
      .chips=${chips}
      .hint=${t('car.hint.details')}
      @card-open=${this.onOpen}
    >
      <div slot="art" class="art">${carArt(block, this.imageFailed, this.onImageError)}</div>
      <div class="soc">
        ${line ? html`<p class="line">${ico(paused ? 'pause' : 'bolt', 15)}<span>${line}</span></p>` : nothing}
        ${socBar(block.soc)}
      </div>
    </hp-hero-card>`;
  }

  private readonly onImageError = (): void => {
    this.imageFailed = true;
  };

  // ---------- the tiles ----------

  // a tile and its badge: the group tile, whose badge is its own button, where the tile has a quick action; the device tile, with no badge button, where it has none
  private tile(model: TileModel, quick: Quick | null, controls: unknown = nothing) {
    const {t} = this.storeController.store;
    const {name, kind, state, line, icon, tone, active = false, attention = false, washed = false} = model;
    if (!quick)
      return html`<hp-device-tile
        data-size=${this.size}
        .kind=${kind}
        .name=${name}
        .state=${state}
        .line=${line}
        .icon=${icon}
        .tone=${tone}
        .active=${active}
        .attention=${attention}
        .washed=${washed}
        .acts=${true}
        .hint=${t('car.hint.details')}
        @tile-tap=${this.onOpen}
        >${controls}</hp-device-tile
      >`;
    return html`<hp-group-tile
      data-size=${this.size}
      .kind=${kind}
      .name=${name}
      .state=${state}
      .count=${line}
      .icon=${icon}
      .tone=${tone}
      .active=${active}
      .attention=${attention}
      .washed=${washed}
      .acts=${true}
      .hint=${t('car.hint.details')}
      .badgeLabel=${quick.label}
      @badge-tap=${(e: Event) => {
        e.stopPropagation();
        quick.run();
      }}
      @tile-tap=${this.onOpen}
      >${controls}</hp-group-tile
    >`;
  }

  // the charger: the current limit it is set to, its status under the name, and (on a tile big enough) the amps to choose; its lock is a labelled row of its sheet, not a bare switch on the tile (HIG, Toggles)
  private renderCharger(inputs: CarFeatureInputs) {
    const {charger: wallbox} = inputs;
    const view = this.charger;
    const {t} = this.storeController.store;
    if (!view) return nothing;
    const {power} = view;
    const amps = power.chosen ?? '';
    const controls = !view.available
      ? nothing
      : html`<div slot="controls" class="ctl">
          <hp-seg
            .label=${power.label}
            .moreLabel=${t('common.moreModes')}
            .selectedText=${(mode: string) => t('common.modeSelected', {mode})}
            .options=${power.options}
            .value=${power.chosen}
            .disabled=${power.disabled}
            .tone=${'var(--c-ev)'}
            @change=${(e: CustomEvent<SegChangeDetail>) => {
              e.stopPropagation();
              if (power.id !== null) this.ask(setAmps({id: power.id}, Number(e.detail.value)), Number(e.detail.value));
            }}
          ></hp-seg>
        </div>`;
    const charging = (wallbox.power ?? 0) > 0;
    return this.tile(
      {
        name: t('car.item.charger'),
        kind: view.available ? view.line : view.unavailable.title,
        state: view.available ? (amps ? t('car.charger.amps', {n: amps}) : t('car.charger.amps', {n: '–'})) : '–',
        icon: 'bolt',
        tone: 'car',
        active: charging,
        attention: !view.available,
      },
      null,
      controls,
    );
  }

  // this charge, while the cable is in: the kWh the charger delivered since the plug went in, what they cost, and since when; a tap opens the charging's sheet
  private renderSession(inputs: CarFeatureInputs) {
    const {t, fmt} = this.storeController.store;
    const charge = thisCharge(inputs, this.history.data, Date.now(), {t, fmt});
    if (!charge) return nothing;
    return this.tile(
      {
        name: t('car.item.session'),
        kind: [charge.since, charge.cost].filter(Boolean).join(' · ') || undefined,
        state: charge.kwh,
        icon: 'bolt',
        tone: 'car',
        active: inputs.car?.charging ?? false,
      },
      null,
    );
  }

  // the car's small numbers in one tile: the odometer as the figure, the 12 V battery and the cabin on the line over its name (a tile's own anatomy, which every size keeps)
  private renderNumbers({car}: CarFeatureInputs) {
    const {t, fmt} = this.storeController.store;
    const {odometer, rest} = smallNumbers(car, {t, fmt});
    if (!odometer && !rest.length) return nothing;
    return this.tile(
      {
        name: odometer ? t('car.odometer') : t('car.item.numbers'),
        kind: rest.map(({label, value}) => `${label} ${value}`).join(' · ') || undefined,
        state: odometer ?? '',
        icon: 'car',
        tone: 'neutral',
      },
      null,
    );
  }

  // the doors' lock: Locked or Unlocked on the tile, and the badge locks, or asks before it unlocks
  private renderLock(inputs: CarFeatureInputs) {
    const lock = this.actions?.lock;
    const {t} = this.storeController.store;
    const {car, ref} = inputs;
    if (!lock || !car || !ref) return nothing;
    const model: TileModel = {
      name: t('car.item.lock'),
      kind: lock.line,
      state: t(lock.locked ? 'car.chip.locked' : 'car.chip.unlocked'),
      icon: lock.locked ? 'lock' : 'unlock',
      tone: lock.locked ? 'ok' : 'warn',
      washed: lock.locked,
      attention: !lock.locked,
    };
    return html`${this.tile(model, {
      label: lock.label,
      run: () => (lock.confirm ? (this.asking = 'unlock') : this.ask(lockCar(ref), true)),
    })}${
      lock.confirm
        ? html`<hp-dialog
            data-ask="unlock"
            .open=${this.asking === 'unlock'}
            .heading=${lock.confirm.title}
            .line=${lock.confirm.line}
            .cancelLabel=${lock.confirm.cancel}
            .confirmLabel=${lock.confirm.confirm}
            @dialog-cancel=${() => (this.asking = false)}
            @dialog-confirm=${() => {
              this.asking = false;
              this.ask(unlockCar(ref), false);
            }}
          ></hp-dialog>`
        : nothing
    }`;
  }

  // the charging switch: what the car is doing, and the badge pauses or resumes it
  private renderCharging(inputs: CarFeatureInputs) {
    const {car} = inputs;
    const {t} = this.storeController.store;
    const pause = this.actions?.pause ?? null;
    if (!car) return nothing;
    const state = pause?.paused
      ? t('car.action.paused')
      : car.charging
        ? t('car.plug.charging')
        : car.plugged
          ? t('car.plug.pluggedIn')
          : t('car.plug.unplugged');
    return this.tile(
      {
        name: t('car.item.charging'),
        state,
        line: pause?.line,
        icon: pause?.paused ? 'pause' : 'bolt',
        tone: 'car',
        active: car.charging && !pause?.paused,
      },
      pause ? {label: pause.label, run: () => this.ask(togglePause({id: pause.id}, pause.paused), pause.paused)} : null,
    );
  }

  // Charge now: a switch, not a door to a sheet: a tap anywhere on the tile turns it on or off (owner, 2026-12-14); On while the charger may charge, by Charge now or by the night window
  // (owner, 2026-12-17), with what follows (until unplugged, night charging, waits for 23:00); a tap on it then stops tonight's charge, and turning it on during a Hilo challenge asks first
  private renderChargeNow() {
    const now = this.actions?.chargeNow;
    if (!now) return nothing;
    const toggle = (e: Event): void => {
      e.stopPropagation();
      if (now.confirm) this.asking = 'chargeNow';
      else this.ask(chargeNowTap(now), !now.on);
    };
    const {t} = this.storeController.store;
    return html`<hp-device-tile
        data-size=${this.size}
        .kind=${now.line}
        .name=${t('car.action.chargeNow')}
        .state=${t(now.on ? 'car.chargeNow.on' : 'car.chargeNow.off')}
        .icon=${'bolt'}
        .tone=${'car'}
        .active=${now.on}
        .acts=${true}
        .hint=${now.label}
        @tile-tap=${toggle}
      ></hp-device-tile
      >${
        now.confirm
          ? html`<hp-dialog
              data-ask="chargeNow"
              .open=${this.asking === 'chargeNow'}
              .heading=${now.confirm.title}
              .line=${now.confirm.line}
              .cancelLabel=${now.confirm.cancel}
              .confirmLabel=${now.confirm.confirm}
              @dialog-cancel=${() => (this.asking = false)}
              @dialog-confirm=${() => {
                this.asking = false;
                this.ask(toggleChargeNow({id: now.id}, true), true);
              }}
            ></hp-dialog>`
          : nothing
      }`;
  }

  // the odometer: a figure tile
  private renderOdometer({detail}: CarViewModel) {
    const row = detail?.status.rows.find(candidate => candidate.label === this.storeController.store.t('car.odometer'));
    if (!row) return nothing;
    return this.tile(
      {
        name: row.label,
        state: `${row.value} ${row.unit}`.trim(),
        icon: 'car',
        tone: 'neutral',
      },
      null,
    );
  }

  // ---------- the map ----------

  // where the car is parked: the frontend's map with the car's marker (and the house's zone), under the card's own tap, which opens the car's sheet
  private renderMap({car, ref}: CarFeatureInputs) {
    if (!car?.position || !ref) return nothing;
    const {store} = this.storeController;
    const {t} = store;
    const title = t('car.item.map');
    const where = whereOf(car, t);
    return html`<section class="mapcard hp-glass" data-size=${this.size}>
      <div class="head">
        <span class="badge" aria-hidden="true">${ico('pin', 22)}</span
        ><span class="name" aria-hidden="true">${title}</span
        >${where ? html`<span class="where" aria-hidden="true">${where}</span>` : nothing}
      </div>
      ${
        // the map is made only while the page is on screen: a hidden page holds none and asks the frontend for nothing
        this.active
          ? // inert: the frontend's zoom buttons and attribution links are neither heard nor reached by Tab, and the card's own button takes the tap
            html`<hp-car-map
              inert
              aria-hidden="true"
              .hass=${store.hass}
              .trackerId=${ref.id('device_tracker', 'tracker')}
              .dark=${this.appearance.value?.theme === 'dark'}
              .failed=${t('car.map.unavailable')}
              .label=${t('car.map.label')}
            ></hp-car-map>`
          : html`<div class="mapheld"></div>`
      }
      <button
        type="button"
        class="tap"
        aria-label=${[title, where].filter(Boolean).join(', ')}
        aria-description=${t('car.hint.details')}
        @click=${this.onOpen}
      ></button>
    </section>`;
  }

  // ---------- the tires ----------

  // the four pressures round the car seen from above, as the old status block drew them
  private renderTires({detail}: CarViewModel) {
    if (!detail) return nothing;
    const {t} = this.storeController.store;
    const {status} = detail;
    const [frontLeft, frontRight, rearLeft, rearRight] = status.tires;
    const tire = ({label, psi, unit, missing, state}: (typeof status.tires)[number]) =>
      html`<div class="tp">
        <div class="k">${label}</div>
        ${figureCell({value: psi, unit, missing})}
        ${state ? html`<div class=${state.ok ? 's' : 's warn'}>${state.text}</div>` : nothing}
      </div>`;
    const words = status.tires
      .map(({label, psi, unit, missing, state}) =>
        [label, missing ? psi : `${psi} ${unit}`, state?.text].filter(Boolean).join(' '),
      )
      .join(', ');
    const title = t('car.item.tires');
    return html`<section class="tires hp-glass" data-size=${this.size}>
      <div class="head">
        <span class="badge" aria-hidden="true">${ico('wheel', 22)}</span
        ><span class="name" aria-hidden="true">${title}</span>
      </div>
      <div class="tpms" aria-hidden="true">
        ${tire(frontLeft)}${carTop(status.color, status.drawing)}${tire(frontRight)}${tire(rearLeft)}${tire(rearRight)}
      </div>
      <button
        type="button"
        class="tap"
        aria-label=${`${title}, ${words}`}
        aria-description=${t('car.hint.details')}
        @click=${this.onOpen}
      ></button>
    </section>`;
  }

  // ---------- the history ----------

  // the last 30 days of charging as one bar a day in the car's colour (a charge is a day's event, not a curve), the kWh of each day, and what they cost under the name; a tap opens the sessions
  private renderHistory({detail, error}: CarViewModel) {
    if (!detail || !this.inputs) return nothing;
    const {store} = this.storeController;
    const {t, fmt} = store;
    const days = this.history.data?.daily ?? [];
    const points: CurvePoint[] = days.map(({day, ev}) => ({t: noonOf(day, fmt), v: ev}));
    const total = sum(days.map(({ev}) => ev));
    const cost = monthCost(this.history.data, this.inputs.charger, {t, fmt});
    return html`<hp-chart-card
      data-size=${this.size}
      .icon=${'clock'}
      .tone=${'car'}
      .name=${t('car.sessions.title')}
      .figure=${days.length ? fmt.integer(total) : ''}
      .unit=${days.length ? 'kWh' : undefined}
      .sub=${error ?? (cost ? t('car.history.sub', {cost}) : t('range.month.label'))}
      .points=${points}
      .bars=${days.length ? days.map(({ev}) => ({parts: [ev]})) : undefined}
      .barColors=${BAR_COLORS}
      .slots=${DAILY_DAYS}
      .formatValue=${(v: number) => `${fmt.fixed(v, 1)} kWh`}
      .hint=${t('car.hint.history')}
      @card-open=${this.onOpen}
    ></hp-chart-card>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-car-item': CarItemElement;
  }
}

if (!customElements.get('hp-car-item')) customElements.define('hp-car-item', CarItemElement);
