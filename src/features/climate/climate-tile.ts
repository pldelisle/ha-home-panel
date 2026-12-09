// <hp-climate-tile>: one of the Climate tiles, a thermostat's, the heat pump's or the house's, as the Climate page's items and a room view draw it: the kit's `<hp-device-tile>` over `climateTileModel`.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over the model: it hands the device tile a model and says what was done, with events up (Lit docs, Events). Under Liquid Glass (spec 43, Controls 13) the tile
// shows the room's temperature first and also sets the setpoint (#1024): a sideways slide or the keys show the value at once in the panel's overlay (and, for a moment, in place of the room's temperature: the device tile's preview) and one `climate.set_temperature` follows once the hand rests (`ControlSender`, ADR 0023, 1,100 ms),
// and a tile big enough (the kit gives up its `controls` slot under 230 px of height) has a stepper and, for the heat pump, its modes (`<hp-seg tone>`). Material keeps the tile it had: no slide, no controls.
// A tap on the tile says `tile-tap` (the device tile's), which the grid that holds the tile reads with `tileKey`, from `data-key` on this element. A room's tile held half a second, right-clicked or given
// the menu key asks about its temperature sensor instead (`AskAboutPress`, spec 36), and its tap does not follow.
// Must not: read an entity or the store's states (the item has what it needs), word a string (the model does), build a command by hand (commands.ts does), open a sheet, or style the device tile.
import {LitElement, html, nothing, unsafeCSS} from 'lit';
import {ifDefined} from 'lit/directives/if-defined.js';
import {clampSetpoint, hpMode, hpTemperature, nextSetpoint, setRoomTemperature} from './commands.ts';
import tileOwn from './climate-tile.element.css?inline';
import type {ClimateItem} from './items.ts';
import {K} from './keys.ts';
import {SEG_TONE} from './seg-tone.ts';
import {ControlSender} from './sender.ts';
import {climateTileModel, scaleSetpoint, type HeaterPictures} from './tile-model.ts';
import {CommandRunner} from '../../ui/commands.ts';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {askAboutDetail} from '../../ui/ask-about-view.ts';
import {AskAboutPress} from '../../ui/controllers/ask-about-press.ts';
import {OptimisticController} from '../../ui/controllers/optimistic.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>
import type {LevelDetail} from '../../ui/device-tile.ts';
import '../../ui/seg.ts'; // defines <hp-seg>
import type {SegChangeDetail} from '../../ui/seg.ts';
import '../../ui/stepper.ts'; // defines <hp-stepper>
import type {StepDetail} from '../../ui/stepper.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class ClimateTile extends LitElement {
  static override properties = {
    item: {attribute: false},
    pictures: {attribute: false},
  };
  /** The item as `climateItems` made it. */
  declare item: ClimateItem | undefined;
  /** The heaters the house chose for its rooms. */
  declare pictures: HeaterPictures | undefined;

  // The element's own rules, its place in the grid and what its controls sit in, are in climate-tile.element.css.
  static override styles = [common, unsafeCSS(forShadow(tileOwn))];

  // the catalog and the formatters; no entity, so no state change reaches the element: the item arrives from the grid
  private readonly storeController = new StoreController(this, {ids: () => []});
  private readonly appearance = new AppearanceConsumer(this);
  private readonly optimistic = new OptimisticController(this);
  private readonly commands = new CommandRunner(this, {
    overlay: this.optimistic,
    t: () => this.storeController.store.t,
  });
  private readonly sender = new ControlSender(this, {overlay: this.optimistic, commands: this.commands});
  // a room asks about its temperature sensor; the house and the heat pump ask nothing
  protected readonly askPress = new AskAboutPress(this, () => {
    const {item} = this;
    return item?.askEntity ? askAboutDetail(item.askEntity, item.name, 'measure') : null;
  });

  constructor() {
    super();
    this.item = undefined;
    this.pictures = undefined;
  }

  /** Material keeps the tile it had. */
  private get glass(): boolean {
    const design = this.appearance.value?.design;
    return design !== undefined && design !== 'material';
  }

  // the key the setpoint is held under: a room's, or the heat pump's
  private setpointKey(item: ClimateItem): string | undefined {
    const {target} = item;
    return target && (target.kind === 'hp' ? K.hp.sp(target.entity) : K.sp(target.entity));
  }

  protected override render() {
    const {item} = this;
    if (!item) return nothing;
    const {t, fmt} = this.storeController.store;
    const {target} = item;
    // what the household asked for and Home Assistant has not confirmed shows at once (the overlay), here and in the sheet
    const key = this.setpointKey(item);
    const setpoint = target && key ? this.optimistic.read<number | null>(key, target.value) : undefined;
    const mode =
      target?.kind === 'hp'
        ? this.optimistic.read<string | undefined>(K.hp.mode(target.entity), target.mode)
        : undefined;
    const model = climateTileModel(item, this.pictures, {t, fmt, glass: this.glass, setpoint, mode});
    const {controls} = model;
    return html`<hp-device-tile
      data-key=${item.id}
      .kind=${model.kind}
      .name=${model.name}
      .state=${model.state}
      .note=${model.note ?? ''}
      .marks=${model.marks ?? []}
      .line=${model.line ?? ''}
      .tone=${model.tone ?? 'neutral'}
      .active=${model.active ?? false}
      .washed=${model.washed ?? false}
      .attention=${model.attention ?? false}
      .object=${model.object}
      .icon=${model.icon}
      .acts=${model.acts ?? false}
      .level=${model.level}
      .slide=${model.slide ?? false}
      .slideLabel=${model.slideLabel}
      .slideText=${model.slideText}
      .spoken=${model.spoken}
      .slideStep=${model.slideStep}
      .slideMin=${model.slideMin}
      .slideMax=${model.slideMax}
      .target=${model.target ?? false}
      .glow=${model.glow ?? false}
      @level-input=${this.onInput}
      @level-change=${this.onChange}
    >
      ${
        controls?.stepper || controls?.modes
          ? html`<div slot="controls" class="ctl">
              ${
                controls.stepper
                  ? html`<hp-stepper
                      data-tone=${ifDefined(model.tone === 'cool' ? 'cool' : model.tone === 'heat' ? 'heat' : undefined)}
                      aria-label=${controls.stepper.label}
                      .label=${controls.stepper.label}
                      .value=${controls.stepper.value}
                      .min=${controls.stepper.min}
                      .max=${controls.stepper.max}
                      .step=${controls.stepper.step}
                      .valueText=${controls.stepper.text}
                      .decrementLabel=${t(target?.kind === 'hp' ? 'climate.lowerTarget' : 'climate.lowerSetpoint')}
                      .incrementLabel=${t(target?.kind === 'hp' ? 'climate.raiseTarget' : 'climate.raiseSetpoint')}
                      @step-change=${this.onStep}
                    ></hp-stepper>`
                  : nothing
              }
              ${
                controls.modes
                  ? html`<hp-seg
                      .label=${controls.modes.label}
                      .tone=${SEG_TONE[controls.modes.tone]}
                      .moreLabel=${t('common.moreModes')}
                      .selectedText=${(word: string) => t('common.modeSelected', {mode: word})}
                      .options=${controls.modes.options}
                      .value=${controls.modes.value}
                      @change=${this.onMode}
                    ></hp-seg>`
                  : nothing
              }
            </div>`
          : nothing
      }
    </hp-device-tile>`;
  }

  // the setpoint a level on the Climate scale stands for, on the unit's own step and between its ends
  private setpointOf(level: number): number | undefined {
    const target = this.item?.target;
    return target && scaleSetpoint(level, target);
  }

  // what a command names: the room's thermostat with the name its toast says, or the heat pump
  private command(value: number) {
    const {item} = this;
    const target = item?.target;
    if (!item || !target) return undefined;
    const {fmt} = this.storeController.store;
    return target.kind === 'hp'
      ? hpTemperature({id: target.entity}, value, fmt)
      : setRoomTemperature({id: target.entity, name: item.name}, value, fmt);
  }

  // arrow fields, so the template hands the same functions at every render

  // a slide, or a key, is at a level: the tile shows the setpoint it stands for, and sends nothing yet
  private readonly onInput = (e: CustomEvent<LevelDetail>): void => {
    e.stopPropagation();
    const value = this.setpointOf(e.detail.level);
    const command = value === undefined ? undefined : this.command(value);
    if (command && value !== undefined) this.sender.show(command, value);
  };

  // the hand rests: one call follows once the asking stops, unless it ended where it began
  private readonly onChange = (e: CustomEvent<LevelDetail>): void => {
    e.stopPropagation();
    const value = this.setpointOf(e.detail.level);
    const command = value === undefined ? undefined : this.command(value);
    if (!command || value === undefined) return;
    if (value === this.item?.target?.value) {
      this.optimistic.release(...(command.holds ?? []));
      return;
    }
    this.sender.later(command, value);
  };

  // the stepper says which way a tap went; a room knows the frost guard (down from the lowest is off, up from off is 15), the heat pump does not
  private readonly onStep = (e: CustomEvent<StepDetail>): void => {
    e.stopPropagation();
    const {item} = this;
    const target = item?.target;
    const key = item && this.setpointKey(item);
    if (!target || !key) return;
    const current = this.optimistic.read<number | null>(key, target.value) ?? target.min;
    const delta = e.detail.value > current ? target.step : -target.step;
    const value =
      target.kind === 'hp'
        ? clampSetpoint(current + delta, target.min, target.max, target.step)
        : nextSetpoint(current, delta, target.min, target.max, target.step);
    const command = this.command(value);
    if (command) this.sender.later(command, value);
  };

  // a mode goes now: the heat pump's, shown at once
  private readonly onMode = (e: CustomEvent<SegChangeDetail>): void => {
    e.stopPropagation();
    const target = this.item?.target;
    if (target?.kind !== 'hp') return;
    const {value} = e.detail;
    const word = target.modes?.find(mode => mode.value === value)?.label ?? value;
    this.sender.now(hpMode({id: target.entity}, value, word), value);
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-climate-tile': ClimateTile;
  }
}

if (!customElements.get('hp-climate-tile')) customElements.define('hp-climate-tile', ClimateTile);
