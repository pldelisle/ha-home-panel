// Home's sentence (spec 33): over the smart stack under the house on a tablet, at the head of the Who's home card on a phone (2026-12-05), in English and French; it follows the house when a
// door opens (a new hass), is not on another tab nor on the bare house, takes no tab stop and is no live region, and the line above it no longer
// counts what needs attention. `home_sentence: false` gives the line its count back and draws no sentence.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openFrontDoor, stopCharging} from './live';

// under glass the header says the greeting and the date alone: the sentence is the Morning brief's on a tablet, over the stack under the house,
// and the Who's home card's on a phone, its first lines
const tablet = () => test.info().project.name.startsWith('tablet');
const sentence = (house: House) => house.root().locator(tablet() ? '#hstk hp-home-sentence' : '#hwho hp-home-sentence');
const line = (house: House) => house.root().locator('#hello > div');

test.describe('the full house, in English', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('reads how the house is, under the greeting on Home', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toBeVisible();
    await expect(sentence(house)).toHaveText('All good. Car charging, at 64%, doors closed, 4 lights on.');
    // over the stack's card on a tablet, at the head of the Who's home card on a phone; the greeting draws none
    const [sentenceBox, belowBox] = await Promise.all([
      sentence(house).boundingBox(),
      house
        .root()
        .locator(tablet() ? '#hstk hp-smart-stack .scw' : '#hwho hp-who-card .status')
        .first()
        .boundingBox(),
    ]);
    expect(sentenceBox!.y + sentenceBox!.height).toBeLessThanOrEqual(belowBox!.y);
    await expect(house.root().locator('#hello hp-home-sentence')).toHaveCount(0);
  });

  test('follows the house: a door left open leads, and the line does not count it', async ({house}) => {
    await house.tab('home');
    await stopCharging(house);
    await openFrontDoor(house);
    await expect(sentence(house)).toHaveText(/^Front door open\. Car at 64%, 4 lights on\.$/);
    await expect(line(house)).not.toContainText('needs attention');
  });

  test('is text: no tab stop, no live region, no role', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toBeVisible();
    const p = sentence(house).locator('p');
    await expect(p).not.toHaveAttribute('tabindex');
    await expect(p).not.toHaveAttribute('aria-live');
    await expect(sentence(house)).not.toHaveAttribute('role');
    await expect(sentence(house)).not.toHaveAttribute('aria-live');
    const focusables = await sentence(house).evaluate(
      el => el.shadowRoot!.querySelectorAll('a, button, [tabindex], input, select, textarea').length,
    );
    expect(focusables).toBe(0);
  });

  test('is not on another tab', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toBeVisible();
    await house.tab('lights');
    await expect(sentence(house)).toBeHidden();
  });

  test('passes axe on Home', async ({house}) => {
    await house.tab('home');
    await fontsLoaded(house);
    await expect(sentence(house)).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('the full house, in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('says it in French, with French plurals and list', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toHaveText(
      'Tout va bien. La voiture en recharge, à 64 %, portes fermées et 4 lumières allumées.',
    );
  });
});

test.describe('home_sentence: false', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, home_sentence: false}, time: AFTERNOON}});

  test('draws no sentence, and the line counts what needs attention again', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hello h1')).toBeVisible();
    await expect(sentence(house)).toHaveCount(0);
    await stopCharging(house);
    await openFrontDoor(house);
    await expect(line(house)).toContainText('1 item needs attention');
  });
});

test.describe('the bare house', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('has no sentence: one light and nothing wrong say nothing worth a line', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hello h1')).toBeVisible();
    await expect(sentence(house)).toBeHidden();
  });
});
