// The tour's steps (spec 42, Install 15): the coach marks a person new to the panel is walked through, as a list filtered by what this screen has.
// Pattern: a pure function over a snapshot (Bernhardt, Functional Core, Imperative Shell): the shell measures which targets are on screen and whether the person may arrange, `tourSteps` answers the steps in order (up to six),
// and `<hp-tour>` draws one at a time; a coach mark, as Apple's HIG calls it in Onboarding, is a short note beside the thing it names. A step is a row of `STEPS`, so a seventh would be one line there.
// Must not: read the DOM, the store or the person's data (every input is passed in), decide when the tour shows (`firstRunDue` does) or draw anything.
import type {MessageKey} from '../core/i18n/en.ts';
import type {Translate} from '../core/i18n/messages.ts';

/** The things on the screen a step can point at: the dock, a tile, a tile that slides, the header's pill and the gear. */
export const TOUR_TARGETS = ['dock', 'tile', 'slider', 'pill', 'gear'] as const;

export type TourTarget = (typeof TOUR_TARGETS)[number];

/** The steps, in the order they are walked. */
export type TourStepId = 'dock' | 'tap' | 'slide' | 'pill' | 'gear' | 'hold';

/** One coach mark: what it is, the thing it points at and its words in the person's language. */
export interface Step {
  id: TourStepId;
  target: TourTarget;
  title: string;
  text: string;
}

/** What this screen has: the targets on screen now, whether the person may arrange the page (edit mode, spec 40) and the language. */
export interface TourEnv {
  onScreen: ReadonlySet<TourTarget>;
  arrange: boolean;
  t: Translate;
}

interface Row {
  id: TourStepId;
  target: TourTarget;
  title: MessageKey;
  text: MessageKey;
  /** Only for a person who may arrange. */
  arranging?: true;
}

const STEPS: readonly Row[] = [
  {id: 'dock', target: 'dock', title: 'tour.dock.title', text: 'tour.dock.text'},
  {id: 'tap', target: 'tile', title: 'tour.tap.title', text: 'tour.tap.text'},
  {id: 'slide', target: 'slider', title: 'tour.slide.title', text: 'tour.slide.text'},
  {id: 'pill', target: 'pill', title: 'tour.pill.title', text: 'tour.pill.text'},
  {id: 'gear', target: 'gear', title: 'tour.gear.title', text: 'tour.gear.text'},
  {id: 'hold', target: 'tile', title: 'tour.hold.title', text: 'tour.hold.text', arranging: true},
];

/** The steps this screen has, in order: a step whose target is not on screen is left out, and the hold is for a person who may arrange. */
export const tourSteps = ({onScreen, arrange, t}: TourEnv): Step[] =>
  STEPS.filter(row => onScreen.has(row.target) && (arrange || !row.arranging)).map(row => ({
    id: row.id,
    target: row.target,
    title: t(row.title),
    text: t(row.text),
  }));
