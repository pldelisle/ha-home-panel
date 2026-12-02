// <hp-camera-item>: one camera as an item of an arrangeable page (spec 40, the `camera:<entity_id>` kind): the snapshot tile the Security card draws for it, filling the grid's cell, with its name, its motion line and the Live mark.
// Pattern: humble object (Meszaros, xUnit Test Patterns) over `securityModel`, which words the camera's tile (the same model the Security pane and Home's card place), and `<hp-camera-card>`, which draws it and asks for the camera's sheet on a tap (ADR 0021),
// so the sheet is the Security pane's. A store controller on the camera and its motion sensor (ADR 0012) and the kit's tick, which draws again every ten seconds and so asks for a new snapshot, both only while the page is on screen.
// It draws nothing for a camera the house no longer has (the page's `known` has dropped it by then).
// Must not: read an entity but through `inputs.ts`, hold a string the household reads, open a stream or a sheet (the card asks), or style the card from outside.
import {LitElement, html, nothing, unsafeCSS, type PropertyValues} from 'lit';
import {cameraById} from './inputs.ts';
import {SNAPSHOT_MS, securityModel, type SecurityViewModel} from './model.ts';
import './camera-card.ts'; // defines <hp-camera-card>
import own from './camera-item.element.css?inline';
import {AppearanceConsumer} from '../../ui/controllers/appearance-consumer.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';
import {TickController} from '../../ui/controllers/tick.ts';
import {common} from '../../ui/styles/index.ts';
import {forShadow} from '../../ui/styles/host.ts';

export class CameraItem extends LitElement {
  static override properties = {camera: {}, active: {type: Boolean}};
  /** The entity id of the camera, set by the page. */
  declare camera: string;
  /** The page is on screen: a hidden one listens to no entity, asks for no snapshot and keeps what it drew. */
  declare active: boolean;

  // The element's own rules, its `:host`, are in camera-item.element.css.
  static override styles = [common, unsafeCSS(forShadow(own))];

  // the camera and its motion sensor, which the model reads beside it
  private readonly storeController = new StoreController(this, {
    ids: store => {
      const camera = cameraById(store, this.camera);
      return [this.camera, ...(camera?.motionId ? [camera.motionId] : [])];
    },
  });
  private view: SecurityViewModel['cameras'] | undefined;

  constructor() {
    super();
    this.camera = '';
    this.active = false;
    // `compact` and `glass` come from the shell as host attributes the card's rules test
    new AppearanceConsumer(this);
    // a tick while the page or the browser tab is hidden is skipped, as the pane's is
    new TickController(this, SNAPSHOT_MS, () => this.active && !document.hidden);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('active')) {
      if (this.active) this.storeController.resume();
      else this.storeController.pause();
    }
    const {store} = this.storeController;
    const camera = cameraById(store, this.camera);
    this.view = camera
      ? securityModel(
          {cameras: [camera], sensors: []},
          {now: Date.now(), t: store.t, fmt: store.fmt, batteryLow: store.config.devices.batteryLow},
        ).cameras
      : undefined;
  }

  protected override render() {
    return this.view ? html`<hp-camera-card data-single .view=${this.view}></hp-camera-card>` : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-camera-item': CameraItem;
  }
}

if (!customElements.get('hp-camera-item')) customElements.define('hp-camera-item', CameraItem);
