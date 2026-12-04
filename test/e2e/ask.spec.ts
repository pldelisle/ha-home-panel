// The Ask sheet, end to end (spec 29, "The elements"; #538): the header's button, the sheet, and a chart for a typed question, in English and French, against the harness's AI Task
// (test/houses/ai-task.mjs). The panel is driven the way a person drives it: taps, typing, Enter and Escape. The axe scans of the sheet are a11y.spec.ts's, which scans every sheet.
import {test, expect, eachShownTab, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES} from './houses';
import {
  AI_TASK,
  ASK_CFG,
  ASK_ENTITY,
  QUESTION,
  QUESTION_ABOVE,
  QUESTION_ATTIC,
  QUESTION_COMPARE,
  QUESTION_COMPARE_FR,
  QUESTION_COMPARE_TOTAL,
  QUESTION_USUAL,
  QUESTION_DOOR,
  QUESTION_DOOR_FR,
  QUESTION_DOOR_NONE,
  QUESTION_YESTERDAY,
  QUESTION_FR,
  QUESTION_TOTAL,
  QUESTION_TOTAL_CAR,
  QUESTION_TOTAL_DAY,
  QUESTION_TOTAL_FR,
  TOTAL_CFG,
  aiTaskNow,
  askButton,
  askMessage,
  askDialog,
  askField,
  askSheet,
  chartDrawn,
  openAsk,
  sendQuestion,
  withAsk,
} from './ask';
import {setTextSize} from './settings-controls';

const UNSUPPORTED_PLAIN_EN = 'The panel has no sensor for that, or cannot look that up yet.';
// a house with something to suggest points at the suggestions; one with nothing says only the plain line
const UNSUPPORTED_EN = `${UNSUPPORTED_PLAIN_EN} Try one of the suggestions.`;
const SUGGESTIONS_EN = [
  'Front door: opened this week?',
  'Bedroom: how warm was it yesterday?',
  'Car charging energy: how much last week?',
  'Bedroom: is today usual?',
];

test.describe('a house without an ask block', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('the full house has no Ask button on any tab', async ({house}) => {
    await expect(house.root().locator('#gear')).toBeVisible();
    await eachShownTab(house, async () => {
      await expect(askButton(house)).toHaveCount(0);
    });
  });
});

test.describe('the bare house', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('has no Ask button', async ({house}) => {
    await expect(house.root().locator('#gear')).toBeVisible();
    await expect(askButton(house)).toHaveCount(0);
  });
});

test.describe('an ask block whose entity is not in the house', () => {
  test.use({houseOpts: {cfg: ASK_CFG}});

  test('draws no button until Home Assistant has the entity', async ({house}) => {
    await expect(house.root().locator('#gear')).toBeVisible();
    await expect(askButton(house)).toHaveCount(0);
    await withAsk(house);
  });
});

test.describe('a house with an ask block', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('draws the button on every tab, named for a screen reader', async ({house}) => {
    await withAsk(house);
    await expect(askButton(house)).toHaveAccessibleName('Ask the history');
    const tabs = await eachShownTab(house, async () => {
      await expect(askButton(house)).toBeVisible();
    });
    expect(tabs.length).toBeGreaterThan(1);
  });

  test('a typed question draws the chart, its low and high, the mean and what the panel understood', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Office · last 24 hours · \d+\.\d° to \d+\.\d°$/);
    await expect(sheet.locator('#ask-mean')).toHaveText(/^Mean \d+\.\d°$/);
    await expect(sheet.locator('#ask-understood')).toHaveText('Office · over time · last 24 hours');
    await chartDrawn(house);
    // the answer is in a polite live region, so a screen reader hears it arrive
    await expect(sheet.locator('#ask-result')).toHaveAttribute('aria-live', 'polite');
    await expect(sheet.locator('#ask-result #ask-summary')).toBeVisible();
    // one question, one call to the AI Task
    expect(await house.generated()).toHaveLength(1);
  });

  test('a period the recorder only partly holds is answered for the part it has, and says so', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    // the test house's recorder holds 25 hours of five-minute rows, so "yesterday" is only its last hours
    await sendQuestion(house, QUESTION_YESTERDAY);
    await expect(askSheet(house).locator('#ask-summary')).toHaveText(/^Office · yesterday · /);
    await expect(askSheet(house).locator('#ask-coverage')).toHaveText(/^History starts .+/);
  });

  test('the keyboard is enough: the field has focus on open, Enter sends, Escape closes and gives focus back', async ({
    house,
  }) => {
    await withAsk(house);
    await askButton(house).focus();
    await house.page.keyboard.press('Enter');
    await expect(askField(house)).toBeFocused();
    await expect(askButton(house)).toHaveAttribute('aria-expanded', 'true');
    await house.page.keyboard.type(QUESTION);
    await house.page.keyboard.press('Enter');
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(askDialog(house)).toBeHidden();
    await expect(askButton(house)).toBeFocused();
    await expect(askButton(house)).toHaveAttribute('aria-expanded', 'false');
  });

  test('the sheet closes with its close button and with a tap outside, as the other sheets do', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await askDialog(house).getByRole('button', {name: 'Close'}).click();
    await expect(askDialog(house)).toBeHidden();

    await openAsk(house);
    // a tap on the backdrop: the corner of the screen, beside (or above) the panel
    await askSheet(house)
      .locator('hp-sheet .sheet')
      .click({position: {x: 4, y: 4}});
    await expect(askDialog(house)).toBeHidden();
  });

  test('what leaves the panel is the question, the date and the sensor names: no entity id of the house and no reading', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();

    const [call] = await house.generated();
    expect(call).toMatchObject({domain: 'ai_task', service: 'generate_data', returnResponse: true});
    const sent = JSON.stringify(call.data);
    // the AI Task is the one entity addressed; no other id of the house is in what was sent
    expect(call.data.entity_id).toBe(ASK_ENTITY);
    // no entity id of the house: not one of the ids in its states, the AI Task entity aside (it is what the call addresses, in `entity_id`)
    const states = await house.page.evaluate(() =>
      Object.entries((window as unknown as {hass: {states: Record<string, {state: string}>}}).hass.states).map(
        ([id, entity]) => [id, entity.state] as const,
      ),
    );
    expect(states.length).toBeGreaterThan(50);
    const ids = states.map(([id]) => id).filter(id => id !== ASK_ENTITY && sent.includes(id));
    expect(ids).toEqual([]);
    // the question is in it, and so are the handles the model answers with
    expect(sent).toContain(QUESTION);
    expect(sent).toContain('temp.office');
    // no reading: every numeric state of the house of two characters or more (decimals and integers) is nowhere in what was sent, as a number of its own. The numbers the
    // instructions hold themselves (their examples, the question's, the date's) are not readings, and are told by being in the text with every sensor's line and the question taken out.
    const readings = [
      ...new Set(states.map(([, state]) => state).filter(state => /^-?\d+(\.\d+)?$/.test(state) && state.length >= 2)),
    ];
    expect(readings.length).toBeGreaterThan(5);
    const own = (call.data.instructions as string).replace(QUESTION, '').replace(/^- (?:temp|power)\..*$/gm, '');
    const asNumber = (text: string, reading: string) =>
      new RegExp(`(?<![\\w.-])${reading.replace('.', '\\.')}(?![\\w.])`).test(text);
    for (const reading of readings.filter(reading => !asNumber(own, reading)))
      expect(asNumber(sent, reading), `the reading ${reading}`).toBe(false);
  });

  test('a sensor the catalog does not have is refused: the sheet says it cannot answer, and the model’s words are not shown', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_ATTIC);
    await expect(askSheet(house).locator('#ask-message')).toHaveText(UNSUPPORTED_EN);
    await expect(askSheet(house).locator('hp-ask-answer')).toHaveCount(0);
    await expect(askSheet(house)).not.toContainText('temp.attic');
  });

  test('a question the table does not answer is unsupported too', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, 'Open the garage door');
    await expect(askSheet(house).locator('#ask-message')).toHaveText(UNSUPPORTED_EN);
  });

  test('the sheet opens empty the second time, and the next person reads no question', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(askDialog(house)).toBeHidden();

    await openAsk(house);
    await expect(askField(house)).toHaveValue('');
    await expect(askSheet(house).locator('hp-ask-answer')).toHaveCount(0);
    await expect(askSheet(house).locator('#ask-message')).toHaveCount(0);
    // the first question was asked once: opening the sheet asks the model nothing
    expect(await house.generated()).toHaveLength(1);
  });

  test('the field takes a question of at most as many characters as the model is given', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await expect(askField(house)).toHaveAttribute('maxlength', '200');
  });
});

test.describe('the cheat sheet link', () => {
  const CHEAT_SHEET = 'https://example.com/ask-cheat-sheet';
  const cheatSheet = (house: House) => askSheet(house).locator('#ask-cheat-sheet');

  test.describe('with ask.cheat_sheet set', () => {
    test.use({
      houseOpts: {cfg: {...ASK_CFG, ask: {entity: ASK_ENTITY, cheat_sheet: CHEAT_SHEET}}, aiTask: AI_TASK},
    });

    test('is an icon link in the header, left of Close, as large as Close, that opens the page in a new tab', async ({
      house,
    }) => {
      await withAsk(house);
      await openAsk(house);
      const link = cheatSheet(house);
      await expect(link).toHaveAttribute('href', CHEAT_SHEET);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(link).toHaveAccessibleName('Cheat sheet');
      await expect(link).toHaveAttribute('title', 'Cheat sheet');
      const close = askDialog(house).getByRole('button', {name: 'Close'});
      const [a, b] = await Promise.all([link.boundingBox(), close.boundingBox()]);
      expect(a!.width).toBeGreaterThanOrEqual(44);
      expect(a!.height).toBeGreaterThanOrEqual(44);
      expect(a!.width).toBeCloseTo(b!.width, 0);
      expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x + 0.5);
    });
  });

  test.describe('in French', () => {
    test.use({
      houseOpts: {
        cfg: {...ASK_CFG, ask: {entity: ASK_ENTITY, cheat_sheet: CHEAT_SHEET}, names: KEEP_ENGLISH_NAMES},
        lang: 'fr',
        aiTask: AI_TASK,
      },
    });

    test('is named in French', async ({house}) => {
      await withAsk(house);
      await openAsk(house);
      await expect(cheatSheet(house)).toHaveAccessibleName('Aide-mémoire');
    });

    test('on a phone the heading ends left of the link', async ({house}) => {
      test.skip(!isPhone(house), 'the phone puts Close in the corner');
      await withAsk(house);
      await openAsk(house);
      const heading = askDialog(house, "Interroger l'historique").getByRole('heading');
      // the text's own right edge: the heading is a block as wide as its padding leaves, so a range over its words is measured
      const edge = await heading.evaluate(h => {
        const range = document.createRange();
        range.selectNodeContents(h);
        return Math.max(...[...range.getClientRects()].map(r => r.right));
      });
      const link = await cheatSheet(house).boundingBox();
      expect(edge).toBeLessThan(link!.x);
    });
  });

  test.describe('without ask.cheat_sheet', () => {
    test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK}});

    test('draws no link', async ({house}) => {
      await withAsk(house);
      await openAsk(house);
      await expect(cheatSheet(house)).toHaveCount(0);
    });
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: {...ASK_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', aiTask: AI_TASK, time: AFTERNOON}});

  test('a typed question draws the chart and every line of the answer in French', async ({house}) => {
    await withAsk(house);
    await expect(askButton(house)).toHaveAccessibleName("Interroger l'historique");
    await openAsk(house);
    await expect(askDialog(house, "Interroger l'historique")).toBeVisible();
    await sendQuestion(house, QUESTION_FR);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Office · dernières 24 heures · \d+,\d° à \d+,\d°$/);
    await expect(sheet.locator('#ask-mean')).toHaveText(/^Moyenne \d+,\d°$/);
    await expect(sheet.locator('#ask-understood')).toHaveText('Office · au fil du temps · dernières 24 heures');
    await chartDrawn(house);
  });

  test('a question the panel cannot place is said in French', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, 'Ouvre la porte du garage');
    await expect(askSheet(house).locator('#ask-message')).toContainText("Le panneau n'a pas de capteur pour cela");
  });
});

test.describe('the sheet on a phone', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('covers the screen, with the field at the top of it, in dynamic viewport units', async ({house}) => {
    test.skip(!isPhone(house), 'the phone covers the screen');
    await withAsk(house);
    await openAsk(house);
    const [field, body] = await Promise.all([
      askField(house).boundingBox(),
      askSheet(house).locator('.body').boundingBox(),
    ]);
    const height = house.page.viewportSize()!.height;
    expect(field!.y).toBeLessThan(height / 3);
    expect(body!.height).toBeGreaterThan(height * 0.6);
  });
});

// The ways a question fails (spec 29, "The model of the sheet"; #539): each has its own plain line, and a slow question can be stopped. The harness holds the model's reply
// back by `delayMs` on the page's clock, which Playwright's `clock` runs, so thirty seconds take no real time.
const TIMEOUT_EN = 'That took too long. Try again or ask something simpler.';
const UNAVAILABLE_EN = "The house's model isn't answering right now.";
const retryButton = (house: Parameters<typeof askMessage>[0]) => askSheet(house).locator('#ask-retry');
const cancelButton = (house: Parameters<typeof askMessage>[0]) => askSheet(house).locator('#ask-cancel');

test.describe('a slow model', () => {
  // a reply that takes twenty seconds is slow and still in time; the timeout test holds it back for two minutes
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: {...AI_TASK, delayMs: 20_000}, time: AFTERNOON}});

  test('says what it is doing, and Cancel returns to the field with the question kept and focus on it', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askMessage(house)).toHaveText('Working out what you asked…');
    await expect(cancelButton(house)).toHaveText('Cancel');
    await cancelButton(house).click();
    await expect(askMessage(house)).toHaveCount(0);
    await expect(cancelButton(house)).toHaveCount(0);
    await expect(askField(house)).toHaveValue(QUESTION);
    await expect(askField(house)).toBeFocused();
    // the reply that comes later is dropped, and the model's thirty seconds are over with the cancel
    await house.clock.runFor(150_000);
    await expect(askMessage(house)).toHaveCount(0);
    await expect(askSheet(house).locator('hp-ask-answer')).toHaveCount(0);
    expect(await house.generated()).toHaveLength(1);
  });

  test('a cancelled question can be asked again, and its answer is the one shown', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await cancelButton(house).click();
    await askField(house).press('Enter');
    await expect(askMessage(house)).toHaveText('Working out what you asked…');
    await house.clock.runFor(20_001);
    await expect(askSheet(house).locator('#ask-summary')).toHaveText(/^Office · last 24 hours/);
    expect(await house.generated()).toHaveLength(2);
  });

  test('a second question typed while one is in flight replaces it: the first reply is dropped', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_YESTERDAY);
    await expect.poll(async () => (await house.generated()).length).toBe(1);
    await sendQuestion(house, QUESTION);
    await expect.poll(async () => (await house.generated()).length).toBe(2);
    await house.clock.runFor(20_001);
    await expect(askSheet(house).locator('#ask-summary')).toHaveText(/^Office · last 24 hours/);
    await expect(askSheet(house).locator('#ask-understood')).not.toContainText('yesterday');
  });

  test('focus on Cancel does not fall to the page when the answer arrives: it goes to the field', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await cancelButton(house).focus();
    await house.clock.runFor(20_001);
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    await expect(askField(house)).toBeFocused();
  });

  test('focus on Cancel goes to Try again when the question times out', async ({house}) => {
    await aiTaskNow(house, {delayMs: 120_000});
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await cancelButton(house).focus();
    await house.clock.runFor(30_001);
    await expect(retryButton(house)).toBeFocused();
  });

  test('gives up after thirty seconds, says so and offers to try again', async ({house}) => {
    await aiTaskNow(house, {delayMs: 120_000});
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askMessage(house)).toHaveText('Working out what you asked…');
    await house.clock.runFor(29_000);
    await expect(askMessage(house)).toHaveText('Working out what you asked…');
    await house.clock.runFor(1_001);
    await expect(askMessage(house)).toHaveText(TIMEOUT_EN);
    await expect(cancelButton(house)).toHaveCount(0);
    await expect(askField(house)).toHaveValue(QUESTION);
    // Try again sends the same question once more; this time the model answers at once
    await aiTaskNow(house, {delayMs: 0});
    await retryButton(house).click();
    await expect(askSheet(house).locator('#ask-summary')).toHaveText(/^Office · last 24 hours/);
    const calls = await house.generated();
    expect(calls).toHaveLength(2);
    expect(calls[1].data.instructions).toBe(calls[0].data.instructions);
  });

  test('the progress row keeps its dot still under reduced motion, and breathes otherwise', async ({house}) => {
    const dot = (h: typeof house) => askMessage(h).evaluate(el => getComputedStyle(el, '::before').animationName);
    // the project's browsers are set to reduce motion; this one test asks for the motion first
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askMessage(house)).toBeVisible();
    expect(await dot(house)).toBe('askbreath');
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    expect(await dot(house)).toBe('none');
  });
});

test.describe('a model that does not answer', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: {...AI_TASK, fail: true}, time: AFTERNOON}});

  test('is said so, with Try again, which asks the same question and is answered once the model is back', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askMessage(house)).toHaveText(UNAVAILABLE_EN);
    await expect(askField(house)).toHaveValue(QUESTION);
    // the cause is logged to the console for the one who looks (the loader's), and is the only error this test expects
    expect(house.errors).toEqual(['home-panel ask {code: unknown_error, message: the AI Task failed on purpose}']);
    house.errors.length = 0;
    await aiTaskNow(house, {fail: false});
    await retryButton(house).click();
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    expect(await house.generated()).toHaveLength(2);
  });
});

test.describe('an AI Task entity that is unavailable', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('is said so at once, without a call to it', async ({house}) => {
    await withAsk(house);
    await house.setState(ASK_ENTITY, {state: 'unavailable'});
    await openAsk(house);
    await sendQuestion(house, QUESTION);
    await expect(askMessage(house)).toHaveText(UNAVAILABLE_EN);
    await expect(retryButton(house)).toBeVisible();
    expect(await house.generated()).toHaveLength(0);
  });
});

test.describe('a period the recorder has nothing for', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('names the sensor and the period, and offers no retry (it would answer the same)', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await house.page.evaluate(() => window.house.emptyStatistics(true));
    await sendQuestion(house, QUESTION_YESTERDAY);
    await expect(askMessage(house)).toHaveText('No history for Office yesterday.');
    await expect(askSheet(house).locator('hp-ask-answer')).toHaveCount(0);
    await expect(retryButton(house)).toHaveCount(0);
  });
});

test.describe('the failures in French', () => {
  test.use({
    houseOpts: {
      cfg: {...ASK_CFG, names: KEEP_ENGLISH_NAMES},
      lang: 'fr',
      aiTask: {...AI_TASK, delayMs: 120_000},
      time: AFTERNOON,
    },
  });

  test('the progress row, the timeout and the way to try again are said in French', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_FR);
    await expect(cancelButton(house)).toHaveText('Annuler');
    await house.clock.runFor(30_001);
    await expect(askMessage(house)).toHaveText(
      'Cela a pris trop de temps. Réessayez ou posez une question plus simple.',
    );
    await expect(retryButton(house)).toHaveText('Réessayer');
  });
});

test.describe('moments', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('a door question lists each span with its start, end and length, above the count and the total', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_DOOR);
    const sheet = askSheet(house);
    // the test house's recorder: the door was open for 3 min, 40 s and 65 min; "longer than 1 min" leaves the first and the last
    await expect(sheet.locator('#ask-summary')).toHaveText('2 times, 1 h 08');
    await expect(sheet.locator('#ask-understood')).toHaveText('Front door · open longer than 1 min · last 24 hours');
    const spans = sheet.locator('#ask-moments li');
    await expect(spans).toHaveCount(2);
    await expect(spans.nth(0).locator('.length')).toHaveText('3 min');
    await expect(spans.nth(1).locator('.length')).toHaveText('1 h 05');
    await expect(spans.nth(0).locator('.when')).toHaveText(/^\w{3} \d+:07 [ap]m – \d+:10 [ap]m$/);
    // a list, not a chart: no chart is drawn, and the answer is in the polite live region
    await expect(sheet.locator('hp-chart')).toHaveCount(0);
    await expect(sheet.locator('#ask-result #ask-moments')).toBeVisible();
    await expect(sheet.locator('#ask-more')).toHaveCount(0);
  });

  test('nothing matched is said plainly, and the understood line still says what was asked', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_DOOR_NONE);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText('No moments last 24 hours');
    await expect(sheet.locator('#ask-understood')).toHaveText('Front door · open longer than 120 min · last 24 hours');
    await expect(sheet.locator('#ask-moments')).toHaveCount(0);
    await expect(sheet.locator('#ask-message')).toHaveCount(0);
  });

  test('a threshold over a measure lists the stretches it was met, from statistics', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_ABOVE);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-understood')).toHaveText('Office · above 21° · last 24 hours');
    await expect(sheet.locator('#ask-summary')).toHaveText(/^\d+ times?, /);
    expect(await sheet.locator('#ask-moments li').count()).toBeGreaterThan(0);
    // statistics, not state history, answered it
    const reads = await house.reads();
    expect(reads.some(read => read.startsWith('history/history_during_period '))).toBe(false);
  });

  test('a door question reads the door’s state history, from the sensor behind the handle', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_DOOR);
    await expect(askSheet(house).locator('#ask-moments')).toBeVisible();
    const reads = (await house.reads()).filter(read => read.startsWith('history/history_during_period '));
    expect(reads).toHaveLength(1);
    expect(reads[0]).toContain('binary_sensor.front_door');
  });
});

test.describe('moments in French', () => {
  test.use({
    houseOpts: {cfg: {...ASK_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', aiTask: AI_TASK, time: AFTERNOON},
  });

  test('the count, the total and the understood line are said in French', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_DOOR_FR);
    await expect(askSheet(house).locator('#ask-summary')).toHaveText('2 fois, 1 h 08');
    await expect(askSheet(house).locator('#ask-understood')).toHaveText(
      'Front door · ouvert plus de 1 min · dernières 24 heures',
    );
  });
});

test.describe('totals', () => {
  // the clock is frozen, so the recorder's newest daily row starts at the very instant the question is asked and the period holds the six whole days before it
  test.use({houseOpts: {cfg: TOTAL_CFG, aiTask: AI_TASK, time: AFTERNOON, frozen: true}});

  test('a question about how much gives the figure with its unit and a bar for each day', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_TOTAL);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText('House energy · last 7 days');
    // the figure is the kit's cell: the number, then its unit written small
    await expect(sheet.locator('#ask-total .v')).toHaveText(/^\d+(\.\d)?kWh$/);
    await expect(sheet.locator('#ask-total .v small')).toHaveText('kWh');
    await expect(sheet.locator('#ask-understood')).toHaveText('House energy · total · last 7 days');
    await chartDrawn(house);
    // a bar for each of the days the recorder holds, and the chart is described for a screen reader
    await expect(sheet.locator('hp-chart .apexcharts-bar-area')).toHaveCount(6);
    await expect(sheet.locator('hp-chart .chart')).toHaveAttribute('aria-label', 'House energy by day, last 7 days');
    await expect(sheet.locator('#ask-result #ask-total')).toBeVisible();
    expect(await house.generated()).toHaveLength(1);
  });

  test('is read from the meter behind the handle, by its change, in the window the Energy card shares', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_TOTAL);
    await expect(askSheet(house).locator('#ask-total')).toBeVisible();
    const reads = (await house.reads()).filter(read => read.startsWith('recorder/statistics_during_period '));
    // one read of the 33 daily buckets of both meters, by their change: the Energy card's own, which the question did not ask again (the cache answered it)
    const daily = reads.filter(read => read.includes('"period":"day"') && read.includes('sensor.house_energy'));
    expect(daily).toHaveLength(1);
    expect(daily[0]).toContain('sensor.heater_energy');
    expect(daily[0]).toContain('"types":["change"]');
  });

  test('the car is a power sensor: its means are turned into kWh, from the Energy card’s own daily window', async ({
    house,
  }) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_TOTAL_CAR);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText('Car charging energy · last 7 days');
    await expect(sheet.locator('#ask-total .v small')).toHaveText('kWh');
    await chartDrawn(house);
    // the mean kW of the test house's charger over 24 hours: a few tens of kWh a day, not the few kW of its power
    const figure = await sheet.locator('#ask-total .v').innerText();
    expect(parseFloat(figure)).toBeGreaterThan(50);
    const daily = (await house.reads()).filter(
      read => read.includes('"period":"day"') && read.includes('"types":["mean"]'),
    );
    expect(daily.every(read => read.includes('sensor.charger_power'))).toBe(true);
  });

  test('a day is told by the hour', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_TOTAL_DAY);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText('House energy · yesterday');
    await expect(sheet.locator('hp-chart .chart')).toHaveAttribute('aria-label', 'House energy by hour, yesterday');
    await chartDrawn(house);
    expect(await sheet.locator('hp-chart .apexcharts-bar-area').count()).toBeGreaterThan(12);
  });
});

test.describe('totals in French', () => {
  test.use({
    houseOpts: {cfg: {...TOTAL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', aiTask: AI_TASK, time: AFTERNOON},
  });

  test('the figure, the summary and the description of the bars are said in French', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_TOTAL_FR);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText('Énergie de la maison · 7 derniers jours');
    // the French decimal comma
    await expect(sheet.locator('#ask-total .v')).toHaveText(/^\d+(,\d)?kWh$/);
    await expect(sheet.locator('#ask-understood')).toHaveText('Énergie de la maison · total · 7 derniers jours');
    await expect(sheet.locator('hp-chart .chart')).toHaveAttribute(
      'aria-label',
      'Énergie de la maison par jour, 7 derniers jours',
    );
  });
});

const suggestionButtons = (house: House) => askSheet(house).locator('.suggestion');

test.describe('the suggested questions', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('four from the house’s own sensors are under the field, each a button of at least 44 px', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await expect(suggestionButtons(house)).toHaveText(SUGGESTIONS_EN);
    await expect(askSheet(house).getByRole('group', {name: 'Try asking'})).toBeVisible();
    for (const button of await suggestionButtons(house).all()) {
      const box = await button.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    // the first thing in the sheet is still the field, which has focus
    await expect(askField(house)).toBeFocused();
  });

  test('a tap asks at once, with no call to the AI Task, and the answer is the plan’s own', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await suggestionButtons(house).nth(1).click();
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Bedroom · yesterday · \d+\.\d° to \d+\.\d°$/);
    await expect(sheet.locator('#ask-understood')).toHaveText('Bedroom · over time · yesterday');
    await chartDrawn(house);
    // the field shows what was asked, and the suggestions are gone with the answer
    await expect(askField(house)).toHaveValue(SUGGESTIONS_EN[1]);
    await expect(suggestionButtons(house)).toHaveCount(0);
    expect(await house.generated()).toHaveLength(0);
  });

  test('a door and a meter are answered the same way', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await suggestionButtons(house).nth(0).click();
    await expect(askSheet(house).locator('#ask-understood')).toHaveText('Front door · open · this week');
    await house.page.keyboard.press('Escape');
    await expect(askDialog(house)).toBeHidden();
    await openAsk(house);
    await suggestionButtons(house).nth(2).click();
    await expect(askSheet(house).locator('#ask-understood')).toHaveText('Car charging energy · total · last week');
    await expect(askSheet(house).locator('#ask-total .v small')).toHaveText('kWh');
    expect(await house.generated()).toHaveLength(0);
  });

  test('a suggestion is asked while the model is away: it needs no model', async ({house}) => {
    await withAsk(house);
    await house.setState(ASK_ENTITY, {state: 'unavailable'});
    await openAsk(house);
    await suggestionButtons(house).nth(1).click();
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    expect(await house.generated()).toHaveLength(0);
  });

  test('they come back after an answer of “unsupported”, and a tap on one is answered', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_ATTIC);
    await expect(askMessage(house)).toHaveText(UNSUPPORTED_EN);
    await expect(suggestionButtons(house)).toHaveText(SUGGESTIONS_EN);
    expect(await house.generated()).toHaveLength(1);
    await suggestionButtons(house).nth(1).click();
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    // still the one call: the tap made none
    expect(await house.generated()).toHaveLength(1);
  });

  test('Try again after a failed read reads again from the plan: the model is never asked', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await house.page.evaluate(() => window.house.failStatistics('all'));
    await suggestionButtons(house).nth(1).click();
    await expect(retryButton(house)).toBeVisible();
    expect(house.errors).toEqual([expect.stringContaining('home-panel ask')]);
    house.errors.length = 0;
    await house.page.evaluate(() => window.house.failStatistics(null));
    await retryButton(house).click();
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    expect(await house.generated()).toHaveLength(0);
  });

  test('their words wrap at the largest text without being clipped', async ({house}) => {
    await withAsk(house);
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    await openAsk(house);
    for (const button of await suggestionButtons(house).all()) {
      const fits = await button.evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1);
      expect(fits, await button.innerText()).toBe(true);
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('the suggested questions in French', () => {
  test.use({houseOpts: {cfg: {...ASK_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', aiTask: AI_TASK, time: AFTERNOON}});

  test('are worded in French, and the line of an unsupported question points at them', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await expect(suggestionButtons(house)).toHaveText([
      'Front door\u00a0: quelles ouvertures cette semaine\u00a0?',
      'Bedroom\u00a0: quelle température hier\u00a0?',
      'Énergie de recharge de la voiture\u00a0: combien consommé la semaine dernière\u00a0?',
      "Bedroom\u00a0: est-ce habituel aujourd'hui\u00a0?",
    ]);
    await expect(askSheet(house).getByRole('group', {name: 'Essayez de demander'})).toBeVisible();
    await sendQuestion(house, 'Ouvre la porte du garage');
    await expect(askMessage(house)).toContainText('Essayez une des suggestions.');
  });
});

test.describe('a house with nothing to suggest', () => {
  test.use({houseOpts: {house: 'bare', cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('is the bare field, and its unsupported line does not point at suggestions', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await expect(suggestionButtons(house)).toHaveCount(0);
    await expect(askSheet(house).locator('.suggest')).toHaveCount(0);
    await sendQuestion(house, QUESTION_ATTIC);
    await expect(askMessage(house)).toHaveText(UNSUPPORTED_PLAIN_EN);
    await expect(suggestionButtons(house)).toHaveCount(0);
  });
});

test.describe('a comparison (spec 36)', () => {
  // the recorder reaches back two years, so the week before and the 28 days before are both in it
  test.use({houseOpts: {cfg: TOTAL_CFG, aiTask: AI_TASK, time: AFTERNOON, longRecorder: true}});

  test('a typed comparison gives two sentences, a chart of both weeks, and the understood line', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_COMPARE);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Office · last 7 days · \d+\.\d° to \d+\.\d°$/);
    await expect(sheet.locator('#ask-mean')).toHaveText(/^Mean \d+\.\d°$/);
    // the two sentences are text in the live region, never only in the chart
    await expect(sheet.locator('#ask-result #ask-second')).toHaveText(
      /^(\d+\.\d° (higher|lower) than|About the same as) the 7 days before \(\d+\.\d°\)$/,
    );
    await expect(sheet.locator('#ask-understood')).toHaveText('Office · against the period before · last 7 days');
    await chartDrawn(house);
    // two lines, the week and the week before, named in the legend
    await expect(sheet.locator('hp-chart .apexcharts-series')).toHaveCount(2);
    await expect(sheet.locator('hp-chart .apexcharts-legend')).toContainText('the 7 days before');
    expect(await house.generated()).toHaveLength(1);
  });

  test('a meter against the week before is worded as a percentage with both totals', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_COMPARE_TOTAL);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText('House energy · last 7 days');
    await expect(sheet.locator('#ask-second')).toHaveText(
      /^(\d+% (more|less) than the 7 days before \([\d,.]+ kWh against [\d,.]+ kWh\)|About the same as the 7 days before \([\d,.]+ kWh\))$/,
    );
    await chartDrawn(house);
  });

  test('against the usual, the band it is placed in is said, and drawn behind the day', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_USUAL);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Office · today · /);
    await expect(sheet.locator('#ask-second')).toHaveText(
      /^(Within what is usual|Higher than usual|Lower than usual) for the last 28 days \(\d+\.\d° to \d+\.\d°\)$/,
    );
    await expect(sheet.locator('#ask-understood')).toHaveText('Office · against what is usual · today');
    await chartDrawn(house);
    await expect(sheet.locator('hp-chart .apexcharts-yaxis-annotations rect')).toHaveCount(1);
  });

  test('the fourth suggestion asks whether today is usual, with no call to the AI Task', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await expect(suggestionButtons(house)).toHaveCount(4);
    await suggestionButtons(house).nth(3).click();
    await expect(askSheet(house).locator('#ask-understood')).toHaveText('Bedroom · against what is usual · today');
    await expect(askSheet(house).locator('#ask-second')).toBeVisible();
    expect(await house.generated()).toHaveLength(0);
  });
});

test.describe('a comparison with too little history', () => {
  // the test house's own recorder holds a week of hours: too few days for a band
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('the first sentence is given, and the second says there is not enough history yet', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_USUAL);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Office · today · /);
    await expect(sheet.locator('#ask-second')).toHaveText('Not enough history yet to say what is usual');
  });
});

test.describe('a comparison in French', () => {
  test.use({
    houseOpts: {
      cfg: {...ASK_CFG, names: KEEP_ENGLISH_NAMES},
      lang: 'fr',
      aiTask: AI_TASK,
      time: AFTERNOON,
      longRecorder: true,
    },
  });

  test('the second sentence and the understood line are said in French', async ({house}) => {
    await withAsk(house);
    await openAsk(house);
    await sendQuestion(house, QUESTION_COMPARE_FR);
    const sheet = askSheet(house);
    await expect(sheet.locator('#ask-second')).toHaveText(
      /^(\d+,\d° de (plus|moins) que|À peu près comme) les 7 jours précédents \(\d+,\d°\)$/,
    );
    await expect(sheet.locator('#ask-understood')).toHaveText(
      'Office · par rapport à la période précédente · 7 derniers jours',
    );
  });
});
