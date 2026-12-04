// SceneController: what both of the Now Playing scene's elements hold: the store subscription to the media players only while the host is
// `active`, the view model read at each update through `readScene`, and one redraw at the end of a hold.
// Pattern: Lit reactive controller (Lit docs, Reactive Controllers) composing the kit's StoreController (ADR 0012) and DeadlineController
// over the pure `readScene`: the words and the backdrop cannot differ in what they read or when they let go of a paused speaker.
// Must not: draw, read a setting or StandBy (the host's `active` says both), or decide a deadline (the model's `until` does).
import type {ReactiveController, ReactiveControllerHost} from 'lit';
import {sceneIds} from './ids.ts';
import type {NowPlayingViewModel} from './model.ts';
import {readScene} from './reading.ts';
import {DeadlineController} from '../../ui/controllers/deadline.ts';
import {StoreController} from '../../ui/controllers/store-controller.ts';

type SceneHost = ReactiveControllerHost & HTMLElement & {active: boolean};

export class SceneController implements ReactiveController {
  /** The scene's view model at the last update; null while the host is not active or nothing plays. */
  view: NowPlayingViewModel | null = null;
  private readonly store: StoreController;

  constructor(private readonly host: SceneHost) {
    host.addController(this);
    this.store = new StoreController(host, {ids: store => (host.active ? sceneIds(store) : [])});
    // a speaker held after a pause: one update when the hold ends, which finds it gone
    new DeadlineController(host, () => this.view?.until ?? null);
  }

  // before each render: the read at this instant, or nothing while the scene cannot show
  hostUpdate(): void {
    this.view = this.host.active ? readScene(this.store.store, Date.now()) : null;
  }
}
