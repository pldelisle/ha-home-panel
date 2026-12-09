// <hp-home-stack>: the Home pane's smart stack on a tablet, with the Home sentence's parts as its leading cards under glass (ADR 0076): a Status tile
// ("All good."), then the car, the doors and the lights, each a card that takes its turn beside the rules' own (a speaker playing, a door left open).
// With glass off (Material too) the header's greeting says the sentence, so the stack has no tiles; `say` false (`home_sentence: false`) has none either.
// Pattern: Mediator (Gamma et al., Design Patterns) between two features that never import each other: it reads the live feature's tiles through
// `LiveReading` and hands them to `<hp-smart-stack>` as `lead`, turned into the stack's card view model (`tileCard`); drawn in light DOM (ADR 0033), so the
// pane's rules and its `hp-empty` listener see the stack as before.
// Must not: word anything (the live feature's tiles are worded), compute a check or a card, or read the states but through `LiveReading`.
import {LitElement, html} from 'lit';
import {INITIAL_LIVE_STATE, LiveReading, type HomeTile} from '../features/live/index.ts';
import type {StackCard} from '../features/stack/index.ts';
import '../features/stack/index.ts'; // defines <hp-smart-stack>
import {AppearanceConsumer} from '../ui/controllers/appearance-consumer.ts';

/** One of the Home sentence's tiles as a smart stack card: a problem on the Status tile is amber (it goes first, never pins), the rest take their turn. */
export function tileCard(tile: HomeTile): StackCard {
  return {
    key: `status:${tile.key}`,
    tone: tile.level ? 'amber' : null,
    filler: false,
    icon: tile.icon,
    label: tile.label,
    color: tile.color,
    right: '',
    go: tile.go,
    name: '',
    // a figure with its words under it, or the words alone said large ("All good.", "All closed")
    body: tile.big
      ? [
          {kind: 'big', value: tile.big.value, unit: tile.big.unit},
          ...(tile.text ? [{kind: 'mid' as const, text: tile.text}] : []),
        ]
      : [{kind: 'say', text: tile.text}],
    foot: '',
  };
}

const NO_CARDS: readonly StackCard[] = [];

export class HomeStack extends LitElement {
  static override properties = {active: {type: Boolean}, say: {type: Boolean}};
  /** Home is the tab shown: the tiles follow the house only then. */
  declare active: boolean;
  /** The config's `home_sentence`: false draws no tiles. */
  declare say: boolean;

  private readonly appearance = new AppearanceConsumer(this);
  private readonly reading = new LiveReading(this, {active: () => this.active && this.tiled()});
  private lead: readonly StackCard[] = NO_CARDS;

  constructor() {
    super();
    this.active = false;
    this.say = true;
  }

  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  /** Under glass on a tablet the sentence is the stack's; with glass off the greeting says it. */
  private tiled(): boolean {
    const appearance = this.appearance.value;
    return this.say && appearance?.glass.on === true && !appearance.compact;
  }

  protected override willUpdate(): void {
    const tiles = this.tiled() ? (this.reading.model(INITIAL_LIVE_STATE, false)?.tiles ?? []) : [];
    const next = tiles.map(tileCard);
    // the same cards keep the same array, so the stack is not asked to pick again for nothing
    if (JSON.stringify(next) !== JSON.stringify(this.lead)) this.lead = next.length ? next : NO_CARDS;
  }

  protected override render() {
    return html`<hp-smart-stack .mode=${'home'} .lead=${this.lead}></hp-smart-stack>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'hp-home-stack': HomeStack;
  }
}

if (!customElements.get('hp-home-stack')) customElements.define('hp-home-stack', HomeStack);
