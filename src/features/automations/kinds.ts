// automationsKind: the `auto:<card>` kind of item (spec 44, Dashboards 12): the three cards of the Automations page, each a full row: `auto:today` (the timeline), `auto:flow` (the flow cards: the selected run, the one running now, the last decision, the last
// completed) and `auto:list` (every automation). It stays mostly a page of three cards: a flow chart is not a tile.
// A phone has no flow card (a row of the list opens the flow in a sheet, as it always did, and the flow is not drawn or fetched before it is asked for). The library lists the cards the screen has, so one an admin removed can be added again.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); each item is `<hp-automations-card>` of its part.
// Must not: read an entity or Home Assistant's records (the card's hub does), word anything but the card's name, import the shell or another feature, or hold state.
import {html} from 'lit';
import type {LayoutClass} from '../../core/layout.ts';
import type {EmptyEvent} from '../../ui/events.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './automations-card.ts'; // defines <hp-automations-card>
import type {CardKind} from './automations-card.ts';
import {FLOW_SHEET} from './sheets.ts';

const PREFIX = 'auto:';
const CARDS: readonly CardKind[] = ['today', 'flow', 'list'];

const cardOf = (key: string): CardKind | undefined => CARDS.find(card => key === `${PREFIX}${card}`);
const hasCard = (card: CardKind, cls: LayoutClass): boolean => card !== 'flow' || cls !== 'phone';
const emptyOf = (key: string, ctx: ItemContext) => (e: EmptyEvent) => ctx.setEmpty(key, e.detail.empty);

export const automationsKind: ItemKind = {
  prefix: PREFIX,
  group: 'cards',
  sizes: ['row'],
  default: 'row',
  keys: (_env, cls) => CARDS.filter(card => hasCard(card, cls)).map(card => `${PREFIX}${card}`),
  known: (key, _env, cls) => {
    const card = cardOf(key);
    return card !== undefined && hasCard(card, cls);
  },
  name: (key, {store}) => {
    const card = cardOf(key);
    return card === 'flow'
      ? store.t('automations.card.completed')
      : card === 'list'
        ? store.t('automations.chips.title')
        : store.t('automations.today.title');
  },
  template: (key, size, env: FeatureEnv, ctx) =>
    html`<hp-automations-card
      data-key=${key}
      data-size=${size}
      .kind=${cardOf(key) ?? 'today'}
      .active=${ctx.active}
      .flowOpen=${env.sheetOpen(FLOW_SHEET)}
      ?hidden=${cardOf(key) === 'flow' && ctx.empty(key)}
      @hp-empty=${emptyOf(key, ctx)}
    ></hp-automations-card>`,
};
