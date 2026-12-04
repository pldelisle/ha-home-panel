// Helpers for the Ask sheet: what the specs and the screenshots both do to the made-up house. The full test house has no `ask` block (every header baseline
// depends on it), so a test that needs one sets the config, says what the AI Task answers, and adds the entity the way Home Assistant would.
import {expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

/** The AI Task entity of the test house's `ask` block: a made-up name, added to the house's states by `withAsk`. */
export const ASK_ENTITY = 'ai_task.local_model';

/** The full house, with the Ask sheet switched on. */
export const ASK_CFG = {...FULL_CFG, ask: {entity: ASK_ENTITY}};

/** What a model returns for a question about a room's temperature: the seven flat fields of the wire, the unused ones null and `against` none. */
export const seriesPlan = (sensor: string, period: string) => ({
  form: 'series',
  sensor,
  period,
  test: 'none',
  value: null,
  longer_than_min: null,
  against: 'none',
});

/** What a model returns for a question about when something was in a state: a binary sensor's `on` or `off`, a measure's `above` or `below` with its value. */
export const momentsPlan = (
  sensor: string,
  period: string,
  test: 'on' | 'off' | 'above' | 'below',
  options: {value?: number; longerThanMin?: number} = {},
) => ({
  form: 'moments',
  sensor,
  period,
  test,
  value: options.value ?? null,
  longer_than_min: options.longerThanMin ?? null,
  against: 'none',
});

/** The full house with its energy meters named in the config, so the Ask catalog has them: a house's `energy_total` and the water heater's (both are in the test house's states). */
export const TOTAL_CFG = {
  ...ASK_CFG,
  entities: {
    ...FULL_CFG.entities,
    energy_total: 'sensor.house_energy',
    water_heater_energy: 'sensor.heater_energy',
  },
};

/** What a model returns for a question about how much a meter used. */
export const totalPlan = (sensor: string, period: string) => ({
  form: 'total',
  sensor,
  period,
  test: 'none',
  value: null,
  longer_than_min: null,
  against: 'none',
});

/** What a model returns for a comparison (spec 36): a measure or a meter over a period, against the period before or what is usual. */
export const comparePlan = (sensor: string, period: string, against: 'previous' | 'usual') => ({
  form: 'compare',
  sensor,
  period,
  test: 'none',
  value: null,
  longer_than_min: null,
  against,
});

/**
 * What the AI Task answers, by a substring of the question (the instructions hold the sensors' names too, so a key is words of the question
 * alone, and none that the instructions' own examples hold, such as "how warm was the office yesterday": the office's temperature over the last 24 hours, a sensor the catalog does not have, and, for anything else, the harness's "unsupported".
 */
export const AI_TASK = {
  replies: {
    'office temperature yesterday': seriesPlan('temp.office', 'yesterday'),
    'office temperature over the last day': seriesPlan('temp.office', 'last_24h'),
    'faisait-il au bureau': seriesPlan('temp.office', 'last_24h'),
    'attic temperature': seriesPlan('temp.attic', 'last_24h'),
    // the test house's recorder: the front door was open 3 min, 40 s and 65 min in the last eight hours; the office's mean goes above 21 in several stretches
    'door open for two hours': momentsPlan('door.living_room', 'last_24h', 'on', {longerThanMin: 120}),
    'front door left open': momentsPlan('door.living_room', 'last_24h', 'on', {longerThanMin: 1}),
    'office above 21 degrees': momentsPlan('temp.office', 'last_24h', 'above', {value: 21}),
    'restée ouverte pendant': momentsPlan('door.living_room', 'last_24h', 'on', {longerThanMin: 120}),
    'restée ouverte dans': momentsPlan('door.living_room', 'last_24h', 'on', {longerThanMin: 1}),
    // the test house's recorder: a daily bucket of each of the last sixty days and an hourly one of each of the last 170 hours, for a meter in its states
    'house use over the last seven days': totalPlan('energy.house', 'last_7_days'),
    'house use yesterday': totalPlan('energy.house', 'yesterday'),
    'car use over the last seven days': totalPlan('energy.car', 'last_7_days'),
    'maison a-t-elle consommé': totalPlan('energy.house', 'last_7_days'),
    // a comparison: the week against the week before, and today against the 28 days before it (spec 36)
    'office warmer than the week before': comparePlan('temp.office', 'last_7_days', 'previous'),
    'usual in the office today': comparePlan('temp.office', 'today', 'usual'),
    'house use more than the week before': comparePlan('energy.house', 'last_7_days', 'previous'),
    'plus chaud que la semaine': comparePlan('temp.office', 'last_7_days', 'previous'),
    "plus chaud que d'habitude": comparePlan('temp.office', 'today', 'usual'),
  },
};

/** The questions those replies answer, in English and in French. */
export const QUESTION = 'What was the office temperature over the last day?';
export const QUESTION_YESTERDAY = 'What was the office temperature yesterday?';
export const QUESTION_ATTIC = 'What was the attic temperature?';
export const QUESTION_DOOR = 'Was the front door left open in the last day?';
export const QUESTION_DOOR_NONE = 'Was the front door open for two hours?';
export const QUESTION_ABOVE = 'When was the office above 21 degrees in the last day?';
export const QUESTION_DOOR_FR = "La porte d'entrée est-elle restée ouverte dans les dernières 24 heures ?";
export const QUESTION_DOOR_NONE_FR = "La porte d'entrée est-elle restée ouverte pendant deux heures ?";
export const QUESTION_TOTAL = 'What was the house use over the last seven days?';
export const QUESTION_TOTAL_CAR = 'What was the car use over the last seven days?';
export const QUESTION_TOTAL_DAY = 'What was the house use yesterday?';
export const QUESTION_TOTAL_FR = 'Combien la maison a-t-elle consommé ces sept derniers jours ?';
export const QUESTION_COMPARE = 'Was the office warmer than the week before?';
export const QUESTION_USUAL = 'Is it usual in the office today?';
export const QUESTION_COMPARE_TOTAL = 'Was the house use more than the week before?';
export const QUESTION_COMPARE_FR = 'Faisait-il plus chaud que la semaine précédente au bureau ?';
export const QUESTION_USUAL_FR = "Fait-il plus chaud que d'habitude au bureau aujourd'hui ?";
export const QUESTION_FR = 'Quelle température faisait-il au bureau dans les dernières 24 heures ?';

export const askButton = (house: House) => house.root().locator('#ask');
export const askSheet = (house: House) => house.root().locator('hp-ask-sheet');
export const askField = (house: House) => house.root().locator('#ask-question');
export const askDialog = (house: House, name = 'Ask the history') => house.root().getByRole('dialog', {name});

/** The house has the AI Task entity: Home Assistant added it, and the header draws the button. */
export const withAsk = async (house: House) => {
  await house.setState(ASK_ENTITY, {state: 'unknown'});
  await expect(askButton(house)).toBeVisible();
};

/** Taps the button and waits for the sheet and its field. */
export const openAsk = async (house: House) => {
  await askButton(house).click();
  await expect(askField(house)).toBeVisible();
};

/** Types a question and sends it with Enter. */
export const sendQuestion = async (house: House, question: string) => {
  await askField(house).fill(question);
  await askField(house).press('Enter');
};

/** The chart of the answer is drawn. */
export const chartDrawn = (house: House) =>
  expect(askSheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();

/** What the AI Task answers from now on: the harness reads its table at each call, so a test changes the delay or the failure under a question already asked. */
export const aiTaskNow = (house: House, change: {delayMs?: number; fail?: boolean}) =>
  house.page.evaluate(change => Object.assign((window as unknown as {AI_TASK: object}).AI_TASK, change), change);

export const askMessage = (house: House) => askSheet(house).locator('#ask-message');

/** After a tap: the pointer is moved off the control, and the animations are awaited, so no hover layer is in a screenshot. */
export const settle = async (house: House) => {
  await house.page.mouse.move(0, 0);
  await house.page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => undefined))));
};
