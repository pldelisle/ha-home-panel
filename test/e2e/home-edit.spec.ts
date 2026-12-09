// Edit mode on Home (spec 40, ticket C6, the tracer): an admin holds a finger on Home for 800 ms, or picks "Edit this page" in the Settings popup; the items wobble (a dashed outline under Reduce Motion, which
// every spec here runs with unless it says otherwise), a drag or an arrow key moves one, Done leaves, and the order is saved for the house under `layouts.home.<class>`. Driven as a person drives it, with the pointer and
// the keys; what is read back is the page, the live region and the system data the harness logs. The clock is the page's own, so "800 ms" is `runFor`.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, chromiumOnly, type House} from './fixtures';
import type {Size} from '../../src/core/layout';
import {AFTERNOON, FULL_CFG} from './houses';
import {callsMessage, OFFICE_TILE} from './lights';
import {composedTab} from './composed';
import {pressSleepNow} from './idle';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');

/** the card most of these specs hold, move and resize: Who's home on a phone; a tablet has none (the header's people say it), so the smart stack under the weather card there */
const ITEM = () => (cls() === 'phone' ? 'card:people' : 'card:stack');
const ITEM_NAME = () => (cls() === 'phone' ? "Who's home" : 'Smart stack');
/** what draws the card's content, inert while the page is edited */
const ITEM_BODY = () => (cls() === 'phone' ? 'hp-who-card' : 'hp-home-stack');
/** the sizes the card takes, in the order the handle goes through them */
const ITEM_SIZES = (): readonly Size[] => (cls() === 'phone' ? ['w', 'row'] : ['s', 'w', 'l']);

const pane = (house: House) => house.root().locator('hp-home-pane');
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});

/** the items of Home on screen, in the grid's order: the key and the size each carries (the Rooms title is no item, and a card with nothing to say is not drawn) */
const items = (house: House) =>
  house
    .root()
    .locator('#hhome > [data-key]:not([hidden])')
    .evaluateAll(els =>
      els
        .filter(el => el.getAttribute('data-key') !== 'heading:rooms')
        .map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})),
    );
const keys = async (house: House) => (await items(house)).map(i => i.key);

const centre = async (house: House, key: string) => {
  const box = (await house.root().locator(`#hhome > [data-key="${key}"]`).boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};

/** a finger down on an item and held for `ms` on the page's clock; the caller lifts it */
const holdOn = async (house: House, key: string, ms: number) => {
  const at = await centre(house, key);
  await house.page.mouse.move(at.x, at.y);
  await house.page.mouse.down();
  await house.clock.runFor(ms);
};

const enter = async (house: House) => {
  await house.page.mouse.move(5, 5);
  await holdOn(house, ITEM(), 900);
  await house.page.mouse.up();
  await expect(pane(house)).toHaveAttribute('editing');
};

/** an item dragged onto another's place, as a finger does it, and the drop's settle let go */
const drag = async (house: House, from: string, to: string) => {
  const a = await centre(house, from);
  const b = await centre(house, to);
  await house.page.mouse.move(a.x, a.y);
  await house.page.mouse.down();
  // one move onto the target, as the grid reflows under the finger at each step across the others
  await house.page.mouse.move(b.x, b.y);
  await house.page.mouse.up();
  await house.clock.runFor(100);
};

/** the last write of the house's system data the panel sent */
const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
const lastSave = (house: House) => saves(house).at(-1);

test.describe('entering', () => {
  test('a hold of 700 ms does nothing and at 800 ms the page is edited, the bar is up and a screen reader hears it', async ({
    house,
  }) => {
    await house.tab('home');
    // the page's clock stands still, so only `runFor` moves it: a clock that flows goes on while the checks below run, and a slow machine reaches 800 ms in them
    await house.clock.pauseAt((await house.page.evaluate(() => Date.now())) + 1000);
    await holdOn(house, ITEM(), 700);
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(bar(house)).toBeHidden();
    await house.clock.runFor(100);
    await expect(pane(house)).toHaveAttribute('editing');
    await expect(bar(house)).toBeVisible();
    await expect(live(house)).toHaveText('Edit mode');
    await house.page.mouse.up();
    // the tap that the hold would have been is not one, and nothing was saved by entering
    expect(saves(house)).toEqual([]);
  });

  test('a hold on the ground of the page, in the gap between two cards, enters too', async ({house}) => {
    await house.tab('home');
    const first = (await house.root().locator('#hhome > [data-key]:not([hidden])').first().boundingBox())!;
    // the grid's gap is the page's ground: no item is under the finger
    await house.page.mouse.move(first.x + first.width / 2, first.y + first.height + 8);
    await house.page.mouse.down();
    await house.clock.runFor(800);
    await house.page.mouse.up();
    await expect(pane(house)).toHaveAttribute('editing');
  });

  test('a hold that rests on a button enters, and the tap that lifting the finger would be runs nothing', async ({
    house,
  }) => {
    await house.tab('home');
    const button = house.root().locator('#hscenes hp-scene-tiles button').filter({hasText: 'Movie night'}).first();
    // to the middle of the screen: at the foot of a tablet's first screen the dock stands over the scenes row
    await button.evaluate(el => el.scrollIntoView({block: 'center'}));
    const box = (await button.boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await house.page.mouse.down();
    await house.clock.runFor(900);
    await house.page.mouse.up();
    await expect(pane(house)).toHaveAttribute('editing');
    await house.clock.runFor(1_100);
    expect(
      house.calls.filter(c => /^scene\./.test(c)),
      'the hold ran no scene',
    ).toEqual([]);
  });

  test('a press that moves 11 px, or is lifted, before 800 ms never enters', async ({house}) => {
    await house.tab('home');
    const at = await centre(house, ITEM());
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.clock.runFor(500);
    await house.page.mouse.move(at.x + 11, at.y);
    await house.clock.runFor(1_000);
    await house.page.mouse.up();
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.clock.runFor(700);
    await house.page.mouse.up();
    await house.clock.runFor(1_000);
    await expect(pane(house)).not.toHaveAttribute('editing');
  });

  test('a right click and the menu key enter at once', async ({house}) => {
    await house.tab('home');
    const at = await centre(house, ITEM());
    await house.page.mouse.click(at.x, at.y, {button: 'right'});
    await expect(pane(house)).toHaveAttribute('editing');
    await house.page.keyboard.press('Escape');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.root().locator('#pane-home').focus();
    await house.page.keyboard.press('ContextMenu');
    await expect(pane(house)).toHaveAttribute('editing');
  });

  test('the Settings popup offers Edit this page, closes itself and enters', async ({house}) => {
    await house.tab('home');
    await house.root().locator('#gear').click();
    await expect(house.root().locator('#setpop')).toBeVisible();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('#setpop')).toBeHidden();
    await expect(pane(house)).toHaveAttribute('editing');
    // in edit mode the entry is not offered again, and on another page there is none
    await house.root().locator('#gear').click();
    await expect(house.root().locator('[data-edit]')).toHaveCount(0);
    await house.root().locator('#gear').click();
    await house.root().getByRole('button', {name: 'Done'}).click();
    // Lights is arranged the same way (its own spec); a page that is composed has none, while one is left (composed.ts)
    const composed = await composedTab(house);
    if (composed !== null) {
      await house.tab(composed);
      await house.root().locator('#gear').click();
      await expect(house.root().locator('[data-edit]')).toHaveCount(0);
    }
  });

  // someone who is not an admin arranges for themselves alone (spec 41, D10): test/e2e/own-layout.spec.ts

  test('a slide on a light tile never enters edit mode, and still dims the room', async ({house}) => {
    await house.tab('lights');
    const tile = house.root().locator(`${OFFICE_TILE}:visible`);
    await tile.scrollIntoViewIfNeeded();
    const box = (await tile.boundingBox())!;
    const y = box.y + box.height * 0.6;
    const x = box.x + box.width * 0.5;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    // a second of sliding: the finger moves sideways past the slop at once, and the hold never starts
    for (let i = 1; i <= 10; i++) {
      await house.page.mouse.move(x + (box.width * 0.12 * i) / 10, y);
      await house.clock.runFor(100);
    }
    await house.page.mouse.up();
    await expect
      .poll(() => house.calls.filter(c => /^light\.turn_on /.test(c)).length, callsMessage(house, 'the slide dims'))
      .toBeGreaterThan(0);
    await house.clock.runFor(1_000);
    await expect(house.root().locator('hp-lights-pane')).not.toHaveAttribute('editing');
    await expect(pane(house)).not.toHaveAttribute('editing');
  });
});

test.describe('on a phone, with a finger', () => {
  test.use({hasTouch: true});

  test('a finger held 800 ms enters, and in edit mode a sideways swipe does not leave for the next section', async ({
    house,
  }) => {
    test.skip(cls() !== 'phone', 'the phone swipes between sections');
    await house.tab('home');
    chromiumOnly('a finger is sent as real touch events through CDP, which only Chromium has');
    const cdp = await house.page.context().newCDPSession(house.page);
    const touch = (type: string, x?: number, y?: number) =>
      cdp.send('Input.dispatchTouchEvent', {type, touchPoints: x === undefined ? [] : [{x, y: y!}]});
    /** a swipe to the left that starts in the gap under the third item, the ground of the page */
    const swipe = async () => {
      const box = (await house.root().locator('#pane-home').boundingBox())!;
      const item = (await house.root().locator('#hhome > [data-key]:not([hidden])').nth(2).boundingBox())!;
      const y = item.y + item.height + 8;
      await touch('touchStart', box.x + box.width / 2, y);
      for (let i = 1; i <= 10; i++) await touch('touchMove', box.x + box.width / 2 - i * 20, y);
      await touch('touchEnd');
      await house.clock.runFor(500);
    };

    // a finger held on an item for 800 ms is a hold
    const at = await centre(house, ITEM());
    await touch('touchStart', at.x, at.y);
    await house.clock.runFor(700);
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.clock.runFor(100);
    await expect(pane(house)).toHaveAttribute('editing');
    await touch('touchEnd');
    // the tap the finger would have been runs nothing, and nothing is saved by entering
    expect(saves(house)).toEqual([]);

    // the swipe that shows the next section does nothing while the page is edited, and does as it did once Done is tapped
    await swipe();
    await expect(house.root().locator('#tab-home')).toHaveAttribute('aria-selected', 'true');
    await expect(pane(house)).toHaveAttribute('editing');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await swipe();
    await expect(house.root().locator('#tab-lights')).toHaveAttribute('aria-selected', 'true');
    await cdp.detach();
  });
});

test.describe('in edit mode', () => {
  test('the items take no taps of their own: a scene is not run, and Done gives the tap back', async ({house}) => {
    await house.tab('home');
    await enter(house);
    const scene = house.root().locator('#hscenes hp-scene-tiles').getByRole('button').filter({hasText: 'Movie night'});
    // to the middle of the screen: at the foot of a tablet's first screen the dock stands over the scenes row
    await scene.first().evaluate(el => el.scrollIntoView({block: 'center'}));
    const box = (await house
      .root()
      .locator('#hscenes hp-scene-tiles button')
      .filter({hasText: 'Movie night'})
      .first()
      .boundingBox())!;
    await house.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await house.clock.runFor(1_100);
    expect(
      house.calls.filter(c => /^scene\./.test(c)),
      'editing runs no scene',
    ).toEqual([]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await scene.click();
    await expect.poll(() => house.calls.filter(c => /^scene\./.test(c)).length).toBe(1);
  });

  test('each item is a stop of the keyboard with its name, and its content is inert', async ({house}) => {
    await house.tab('home');
    await enter(house);
    const people = house.root().locator(`#hhome > [data-key="${ITEM()}"]`);
    await expect(people).toHaveAttribute('tabindex', '0');
    await expect(people).toHaveAttribute('aria-label', ITEM_NAME());
    await expect(people.locator(ITEM_BODY())).toHaveAttribute('inert');
    // the Rooms title is no item
    const heading = house.root().locator('#hhome > [data-key="heading:rooms"]');
    if (await heading.count()) await expect(heading).not.toHaveAttribute('tabindex');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(people).not.toHaveAttribute('tabindex');
    await expect(people.locator(ITEM_BODY())).not.toHaveAttribute('inert');
  });

  test('without Reduce Motion the items wobble in two alternating phases, and with it they take a dashed outline', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    const [first, second] = await house.root().locator('#hhome > [data-key]:not([data-key="heading:rooms"])').all();
    await expect(first).toHaveCSS('outline-style', 'dashed');
    await expect(first).toHaveCSS('animation-name', 'none');
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await expect(first).toHaveCSS('outline-style', 'none');
    const names = [
      await first.evaluate(el => getComputedStyle(el).animationName),
      await second.evaluate(el => getComputedStyle(el).animationName),
    ];
    expect(names.sort()).toEqual(['hp-wobble-a', 'hp-wobble-b']);
    for (const el of [first, second]) await expect(el).toHaveCSS('user-select', 'none');
  });

  test('Done stops the wobble, after a drag too, and the next entry wobbles again (WebKit kept it running)', async ({
    house,
  }) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await house.tab('home');
    /** the items whose wobble is running, as the engine has it (WebKit's computed `animation-name` said `none` while it ran on) */
    const wobbling = () =>
      house
        .root()
        .locator('#hhome > [data-key]')
        .evaluateAll(
          els =>
            els.filter(el =>
              el.getAnimations().some(a => a instanceof CSSAnimation && a.animationName.startsWith('hp-wobble')),
            ).length,
        );
    await enter(house);
    await expect.poll(wobbling).toBeGreaterThan(1);
    await drag(house, ITEM(), 'card:weather');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect.poll(wobbling).toBe(0);
    // Escape leaves the same way, and each entry starts the wobble over
    await enter(house);
    await expect.poll(wobbling).toBeGreaterThan(1);
    await house.page.keyboard.press('Escape');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect.poll(wobbling).toBe(0);
  });

  test('a drag saves the new order for the house under layouts.home, and every item keeps its size', async ({
    house,
  }) => {
    await house.tab('home');
    const before = await items(house);
    await enter(house);
    await drag(house, ITEM(), 'card:weather');
    const after = await items(house);
    // the item is put where the weather card was, which gives way: everything else keeps its order and its size
    const people = before.find(i => i.key === ITEM())!;
    const moved = before.filter(i => i !== people);
    moved.splice(
      before.findIndex(i => i.key === 'card:weather'),
      0,
      people,
    );
    expect(after).toEqual(moved);
    await expect.poll(() => lastSave(house)).toBeTruthy();
    const save = lastSave(house) as {
      type: string;
      key: string;
      value: {layouts: {home: Record<string, {items: {key: string; size: string}[]; hidden: string[]}>}};
    };
    expect(save.type).toBe('frontend/set_system_data');
    expect(save.key).toBe('home_panel');
    const saved = save.value.layouts.home[cls()];
    expect(saved.hidden).toEqual([]);
    // what is drawn, in the order drawn and at the sizes drawn, is what was saved (a card with nothing to say is saved too, in its place)
    const drawn = new Set(after.map(i => i.key));
    expect(saved.items.filter(i => drawn.has(i.key))).toEqual(after);
    expect(Object.keys(save.value.layouts.home)).toEqual([cls()]);
  });

  test('a save Home Assistant refuses puts the old order back and toasts why', async ({house}) => {
    await house.tab('home');
    const before = await keys(house);
    await enter(house);
    await house.failNext('set_system_data');
    await drag(house, ITEM(), 'card:weather');
    await expect(house.root().locator('hp-toast #toast')).toContainText(
      "Couldn't save the layout: the save failed on purpose",
    );
    await expect.poll(() => keys(house)).toEqual(before);
    await expect(pane(house)).toHaveAttribute('editing');
  });

  test('the arrow keys move a focused item, focus stays on it, and the move is said and saved', async ({house}) => {
    await house.tab('home');
    const before = await keys(house);
    await enter(house);
    const people = house.root().locator(`#hhome > [data-key="${ITEM()}"]`);
    await people.focus();
    await house.page.keyboard.press('ArrowLeft');
    const at = before.indexOf(ITEM());
    const moved = [...before];
    moved.splice(at - 1, 0, ...moved.splice(at, 1));
    await expect.poll(() => keys(house)).toEqual(moved);
    await expect(people).toBeFocused();
    await expect(live(house)).toHaveText(`${ITEM_NAME()}, position ${at} of ${before.length}`);
    await expect.poll(() => (lastSave(house) as {value: unknown} | undefined)?.value).toBeTruthy();
  });

  test('Done, Escape, another section and three minutes without a touch each leave, and nothing is discarded', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await drag(house, ITEM(), 'card:weather');
    const arranged = await keys(house);

    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(pane(house)).not.toHaveAttribute('editing');
    await expect(bar(house)).toBeHidden();
    await expect(live(house)).toHaveText('Done');
    expect(await keys(house)).toEqual(arranged);

    await enter(house);
    await house.page.keyboard.press('Escape');
    await expect(pane(house)).not.toHaveAttribute('editing');

    await enter(house);
    await house.tab('lights');
    await house.tab('home');
    await expect(pane(house)).not.toHaveAttribute('editing');

    await enter(house);
    await house.clock.runFor(179_000);
    await expect(pane(house)).toHaveAttribute('editing');
    await house.clock.runFor(2_000);
    await expect(pane(house)).not.toHaveAttribute('editing');
    expect(await keys(house)).toEqual(arranged);
  });

  test('a touch inside edit mode starts the three minutes over', async ({house}) => {
    await house.tab('home');
    await enter(house);
    await house.clock.runFor(170_000);
    await house.page.mouse.click(5, 5);
    await house.clock.runFor(170_000);
    await expect(pane(house)).toHaveAttribute('editing');
    await house.clock.runFor(20_000);
    await expect(pane(house)).not.toHaveAttribute('editing');
  });

  test('the panel going idle leaves', async ({house}) => {
    await house.tab('home');
    await enter(house);
    await pressSleepNow(house);
    await expect(house.root().locator('#app')).toHaveClass(/\bidle\b/);
    await expect(pane(house)).not.toHaveAttribute('editing');
  });

  test('axe finds nothing serious in edit mode', async ({house}) => {
    await house.tab('home');
    await enter(house);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(
      violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
    ).toEqual([]);
  });
});

/** an item's controls: the overlay's box for the key, whose buttons a person presses */
const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);
const handle = (house: House, key: string) => controls(house, key).locator('.handle');
const menuButton = (house: House, key: string) => controls(house, key).locator('.menu-btn');
const menu = (house: House, key: string) => controls(house, key).getByRole('menu');
const sizeOf = async (house: House, key: string) => (await items(house)).find(i => i.key === key)?.size;
/** the saved layout's size of a key, as the last write holds it */
const savedSize = (house: House, key: string) =>
  (
    lastSave(house) as {value: {layouts: {home: Record<string, {items: {key: string; size: string}[]}>}}} | undefined
  )?.value.layouts.home[cls()].items.find(i => i.key === key)?.size;

/** the size a tap on the handle gives: the next of the card's sizes, the first again after the last */
const nextOf = (sizes: readonly Size[], size: string): Size => sizes[(sizes.indexOf(size as Size) + 1) % sizes.length];
/** the sizes Weather takes: tall, large and a full row */
const WEATHER: readonly Size[] = ['t', 'l', 'row'];
/** the words of the sizes, as the menu and the live region say them (the live region in lower case) */
const WORD: Record<Size, string> = {s: 'Small', w: 'Wide', t: 'Tall', l: 'Large', x: 'Three columns', row: 'Full row'};

test.describe('sizes and the menu', () => {
  test('the handle goes to the next size the kind allows, wraps, saves with the size and says it', async ({house}) => {
    await house.tab('home');
    await enter(house);
    // a tap goes to the card's next size, and once past the last back to the first: here, round to where it started
    const start = (await sizeOf(house, ITEM()))!;
    let size = start;
    for (let i = 0; i < ITEM_SIZES().length; i++) {
      size = nextOf(ITEM_SIZES(), size);
      await handle(house, ITEM()).click();
      await expect.poll(() => sizeOf(house, ITEM())).toBe(size);
      await expect(live(house)).toHaveText(`${ITEM_NAME()}, ${WORD[size as Size].toLowerCase()}`);
      await expect.poll(() => savedSize(house, ITEM())).toBe(size);
    }
    expect(size).toBe(start);
    // a glance tile goes small, wide and back to small
    const tile = (await keys(house)).find(k => k.startsWith('card:glance.'))!;
    expect(await sizeOf(house, tile)).toBe('s');
    await handle(house, tile).click();
    await expect.poll(() => sizeOf(house, tile)).toBe('w');
    await handle(house, tile).click();
    await expect.poll(() => sizeOf(house, tile)).toBe('s');
    await expect.poll(() => saves(house).length).toBe(ITEM_SIZES().length + 2);
  });

  test('an item with one size has no handle, and the handle is a button with a name, by keyboard too', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await expect(handle(house, 'card:scenes')).toHaveCount(0);
    await expect(menuButton(house, 'card:scenes')).toHaveCount(1);
    const button = handle(house, 'card:weather');
    const start = (await sizeOf(house, 'card:weather')) as Size;
    const other = nextOf(WEATHER, start);
    await expect(button).toHaveAccessibleName(`Change the size of Weather, now ${WORD[start]}`);
    await button.focus();
    await house.page.keyboard.press('Enter');
    await expect.poll(() => sizeOf(house, 'card:weather')).toBe(other);
    await expect(live(house)).toHaveText(`Weather, ${WORD[other].toLowerCase()}`);
    await expect(button).toHaveAccessibleName(`Change the size of Weather, now ${WORD[other]}`);
    await expect(button).toBeFocused();
    await house.page.keyboard.press('Space');
    await expect.poll(() => sizeOf(house, 'card:weather')).toBe(nextOf(WEATHER, other));
  });

  test('the controls stand over their item: the handle at its bottom right, the menu button straddling its top right corner', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    const atCorners = async (key: string) => {
      const item = (await house.root().locator(`#hhome > [data-key="${key}"]`).boundingBox())!;
      const h = (await handle(house, key).boundingBox())!;
      const m = (await menuButton(house, key).boundingBox())!;
      return {
        handle:
          Math.abs(h.x + h.width - (item.x + item.width)) < 4 && Math.abs(h.y + h.height - (item.y + item.height)) < 4,
        // the menu button's 44px target straddles the corner: 12px past the item's right edge and its top
        menu: Math.abs(m.x + m.width - (item.x + item.width + 12)) < 4 && Math.abs(m.y - (item.y - 12)) < 4,
        target: h.width >= 44 && m.width >= 44,
      };
    };
    for (const key of ['card:weather', ITEM()])
      expect(await atCorners(key)).toEqual({handle: true, menu: true, target: true});
    // a resize takes them along
    const other = nextOf(ITEM_SIZES(), (await sizeOf(house, ITEM()))!);
    await handle(house, ITEM()).click();
    await expect.poll(() => sizeOf(house, ITEM())).toBe(other);
    await expect.poll(() => atCorners(ITEM())).toEqual({handle: true, menu: true, target: true});
    // and they are gone with edit mode
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(house.root().locator('hp-item-controls')).toHaveCount(0);
  });

  test('the menu button opens a menu with the moves, each size with the one now checked, and Remove enabled', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await menuButton(house, ITEM()).click();
    const list = menu(house, ITEM());
    await expect(list).toBeVisible();
    await expect(list).toHaveAccessibleName(`Options for ${ITEM_NAME()}`);
    await expect(list.getByRole('menuitem')).toHaveText(['Move earlier', 'Move later', 'Remove']);
    await expect(list.getByRole('menuitemradio')).toHaveText(ITEM_SIZES().map(size => WORD[size]));
    const now = await sizeOf(house, ITEM());
    for (const size of ITEM_SIZES())
      await expect(list.getByRole('menuitemradio', {name: WORD[size], exact: true})).toHaveAttribute(
        'aria-checked',
        String(now === size),
      );
    await expect(list.getByRole('menuitem', {name: 'Remove'})).toBeEnabled();
    // the first item cannot go earlier and the last cannot go later
    await house.page.keyboard.press('Escape');
    const all = await keys(house);
    await menuButton(house, all[0]).click();
    await expect(menu(house, all[0]).getByRole('menuitem', {name: 'Move earlier'})).toBeDisabled();
    await expect(menu(house, all[0]).getByRole('menuitem', {name: 'Move later'})).toBeEnabled();
    await house.page.keyboard.press('Escape');
    await menuButton(house, all.at(-1)!).click();
    await expect(menu(house, all.at(-1)!).getByRole('menuitem', {name: 'Move later'})).toBeDisabled();
    await expect(menu(house, all.at(-1)!).getByRole('menuitem', {name: 'Move earlier'})).toBeEnabled();
  });

  test('the menu has the focus as soon as it opens, so an Escape at once closes it and edit mode stays', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await menuButton(house, ITEM()).scrollIntoViewIfNeeded();
    // the press and what has the focus right after it, in one task: the popover's `toggle` has not come yet
    const focused = await menuButton(house, ITEM()).evaluate(button => {
      (button as HTMLButtonElement).click();
      return (button.getRootNode() as ShadowRoot).activeElement?.getAttribute('role');
    });
    expect(focused).toBe('menuitem');
    await house.page.keyboard.press('Escape');
    await expect(menu(house, ITEM())).toBeHidden();
    await expect(menuButton(house, ITEM())).toBeFocused();
    await expect(pane(house)).toHaveAttribute('editing');
  });

  test('Move earlier and Move later move the item one place, save it, say its position and give the focus back', async ({
    house,
  }) => {
    await house.tab('home');
    const before = await keys(house);
    await enter(house);
    const at = before.indexOf(ITEM());
    await menuButton(house, ITEM()).click();
    await menu(house, ITEM()).getByRole('menuitem', {name: 'Move earlier'}).click();
    const earlier = [...before];
    earlier.splice(at - 1, 0, ...earlier.splice(at, 1));
    await expect.poll(() => keys(house)).toEqual(earlier);
    await expect(live(house)).toHaveText(`${ITEM_NAME()}, position ${at} of ${before.length}`);
    await expect(menu(house, ITEM())).toBeHidden();
    await expect(menuButton(house, ITEM())).toBeFocused();
    await expect.poll(() => lastSave(house)).toBeTruthy();
    // and back: later
    await menuButton(house, ITEM()).click();
    await menu(house, ITEM()).getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => keys(house)).toEqual(before);
    await expect(live(house)).toHaveText(`${ITEM_NAME()}, position ${at + 1} of ${before.length}`);
    await expect(menuButton(house, ITEM())).toBeFocused();
  });

  test('a size picked in the menu is saved, said and checked the next time', async ({house}) => {
    await house.tab('home');
    await enter(house);
    const other = nextOf(WEATHER, (await sizeOf(house, 'card:weather'))!);
    await menuButton(house, 'card:weather').click();
    await menu(house, 'card:weather').getByRole('menuitemradio', {name: WORD[other]}).click();
    await expect.poll(() => sizeOf(house, 'card:weather')).toBe(other);
    await expect(live(house)).toHaveText(`Weather, ${WORD[other].toLowerCase()}`);
    await expect.poll(() => savedSize(house, 'card:weather')).toBe(other);
    await expect(menuButton(house, 'card:weather')).toBeFocused();
    await menuButton(house, 'card:weather').click();
    await expect(menu(house, 'card:weather').getByRole('menuitemradio', {name: WORD[other]})).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('all by keyboard: Enter or Space on an item opens its menu, the arrows go through the entries, Enter moves it, Escape closes only the menu, and the focus returns to the item', async ({
    house,
  }) => {
    await house.tab('home');
    const before = await keys(house);
    await enter(house);
    const people = house.root().locator(`#hhome > [data-key="${ITEM()}"]`);
    await people.focus();
    await house.page.keyboard.press('Enter');
    const list = menu(house, ITEM());
    await expect(list).toBeVisible();
    await expect(list.getByRole('menuitem', {name: 'Move earlier'})).toBeFocused();
    await house.page.keyboard.press('ArrowDown');
    await expect(list.getByRole('menuitem', {name: 'Move later'})).toBeFocused();
    // the entries are not the item's arrows: nothing moved
    expect(await keys(house)).toEqual(before);
    await house.page.keyboard.press('ArrowUp');
    await house.page.keyboard.press('Enter');
    const at = before.indexOf(ITEM());
    const moved = [...before];
    moved.splice(at - 1, 0, ...moved.splice(at, 1));
    await expect.poll(() => keys(house)).toEqual(moved);
    // asked from the item, a choice gives the focus back to the item
    await expect(people).toBeFocused();
    // Space opens it too, and Escape closes only the menu: the focus is the item's again and edit mode goes on
    await house.page.keyboard.press('Space');
    await expect(list).toBeVisible();
    // the menu has taken the focus, and the entry is not pressed by the key coming up
    await expect(list.locator(':focus')).toHaveCount(1);
    expect(await keys(house)).toEqual(moved);
    await house.page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(people).toBeFocused();
    await expect(pane(house)).toHaveAttribute('editing');
    // from its button the menu opens with the arrow, Home and End go to the ends, and Escape gives the focus back to the button
    await menuButton(house, ITEM()).focus();
    await house.page.keyboard.press('ArrowDown');
    await expect(list).toBeVisible();
    await expect(list.locator(':focus')).toHaveCount(1);
    await house.page.keyboard.press('End');
    await expect(list.getByRole('menuitem', {name: 'Remove'})).toBeFocused();
    await house.page.keyboard.press('Home');
    // Move earlier can go no further now that the item leads, so the first entry to choose is Move later
    await expect(
      list.getByRole('menuitem', {name: moved.indexOf(ITEM()) === 0 ? 'Move later' : 'Move earlier'}),
    ).toBeFocused();
    await house.page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(menuButton(house, ITEM())).toBeFocused();
    await expect(pane(house)).toHaveAttribute('editing');
    // and Escape with no menu open leaves, as before
    await house.page.keyboard.press('Escape');
    await expect(pane(house)).not.toHaveAttribute('editing');
  });

  test('the item is the page\u2019s one stop of the keyboard: the menu button, the badge and the size handle are out of the Tab order and still named', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await expect(house.root().locator(`#hhome > [data-key="${ITEM()}"]`)).toHaveAttribute('tabindex', '0');
    for (const part of ['.handle', '.menu-btn', '.badge']) {
      await expect(controls(house, ITEM()).locator(part)).toHaveAttribute('tabindex', '-1');
    }
    // out of the Tab key, not out of a screen reader's reach: each is a button with its name
    await expect(controls(house, ITEM()).getByRole('button', {name: /^Options for /})).toHaveCount(1);
    await expect(controls(house, ITEM()).getByRole('button', {name: /^Remove /})).toHaveCount(1);
    await expect(handle(house, ITEM())).toHaveAccessibleName(/^Change the size of /);
  });

  test('the controls step aside while an item is lifted, and a drop puts them back', async ({house}) => {
    await house.tab('home');
    await enter(house);
    const a = await centre(house, ITEM());
    await house.page.mouse.move(a.x, a.y);
    await house.page.mouse.down();
    await house.page.mouse.move(a.x + 40, a.y + 4);
    await expect(house.root().locator('hp-item-controls')).toBeHidden();
    await house.page.mouse.up();
    await house.clock.runFor(100);
    await expect(house.root().locator('hp-item-controls')).toBeVisible();
    await expect(handle(house, ITEM())).toBeVisible();
  });

  test('the items slide to their new places unless Reduce Motion is on', async ({house}) => {
    await house.tab('home');
    await enter(house);
    // the slides are Element.animate calls, counted as they are made (they end in a quarter of a second)
    await house.page.evaluate(() => {
      const w = window as unknown as {slides: number};
      w.slides = 0;
      const original = Reflect.get<Element, 'animate'>(Element.prototype, 'animate');
      Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
        w.slides++;
        return original.apply(this, args);
      };
    });
    const slides = () => house.page.evaluate(() => (window as unknown as {slides: number}).slides);
    // a glance tile takes one column or two on every screen, so a tap changes its box
    const tile = (await keys(house)).find(k => k.startsWith('card:glance.'))!;
    await handle(house, tile).click();
    await expect.poll(() => sizeOf(house, tile)).toBe('w');
    expect(await slides(), 'Reduce Motion: no slide').toBe(0);
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await handle(house, tile).click();
    await expect.poll(() => sizeOf(house, tile)).toBe('s');
    expect(await slides()).toBeGreaterThan(0);
  });

  test('axe finds nothing serious with a menu open', async ({house}) => {
    await house.tab('home');
    await enter(house);
    await menuButton(house, ITEM()).click();
    await expect(menu(house, ITEM())).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(
      violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
    ).toEqual([]);
  });
});

test.describe('a save made on a house that keeps other things in its system data', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      sysdata: {home_panel: {light_order: ['office'], light_links: [['a', 'b']]}},
    },
  });

  test('writes what Home Assistant has now with the layout merged in: the Lights order and links survive', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await drag(house, ITEM(), 'card:weather');
    await expect.poll(() => lastSave(house)).toBeTruthy();
    const value = (lastSave(house) as {value: Record<string, unknown>}).value;
    expect(value.light_order).toEqual(['office']);
    expect(value.light_links).toEqual([['a', 'b']]);
    expect(Object.keys(value.layouts as object)).toEqual(['home']);
  });
});

test.describe('a drop that lands after edit mode ended', () => {
  test('is neither saved nor said: the live region keeps saying Done', async ({house}) => {
    await house.tab('home');
    await enter(house);
    const a = await centre(house, ITEM());
    const b = await centre(house, 'card:weather');
    await house.page.mouse.move(a.x, a.y);
    await house.page.mouse.down();
    await house.page.mouse.move(b.x, b.y);
    // Done is pressed from the keyboard while the finger is still down
    await bar(house).getByRole('button', {name: 'Done'}).focus();
    await house.page.keyboard.press('Enter');
    await expect(pane(house)).not.toHaveAttribute('editing');
    await house.page.mouse.up();
    await house.clock.runFor(100);
    expect(saves(house)).toEqual([]);
    await expect(live(house)).toHaveText('Done');
  });
});

test.describe('after a reload with a layout saved for the house', () => {
  const saved = {
    home_panel: {
      layouts: {
        home: {
          tablet: {
            items: [
              {key: 'card:people', size: 'w'},
              {key: 'card:weather', size: 'l'},
            ],
            hidden: [],
          },
          phone: {
            items: [
              {key: 'card:people', size: 'row'},
              {key: 'card:weather', size: 'row'},
            ],
            hidden: [],
          },
        },
      },
    },
  };
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, sysdata: saved}});

  test('Home draws the saved items first, at their saved sizes, and the rest of today’s view after them', async ({
    house,
  }) => {
    await house.tab('home');
    const drawn = await items(house);
    expect(drawn.slice(0, 2).map(i => i.key)).toEqual(['card:people', 'card:weather']);
    expect(drawn.slice(0, 2).map(i => i.size)).toEqual(cls() === 'phone' ? ['row', 'row'] : ['w', 'l']);
    expect(new Set(drawn.map(i => i.key)).size, 'each item once').toBe(drawn.length);
    expect(drawn.length).toBeGreaterThan(5);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the bar, the Settings entry and what a screen reader hears are in French', async ({house}) => {
    await house.tab('home');
    await house.root().locator('#gear').click();
    await expect(house.root().locator('[data-edit]')).toContainText('Modifier cette page');
    await house.root().locator('[data-edit]').click();
    await expect(live(house)).toHaveText('Mode modification');
    await expect(house.root().getByRole('toolbar', {name: 'Modification de la page'})).toBeVisible();
    await house.root().getByRole('button', {name: 'Terminé'}).click();
    await expect(live(house)).toHaveText('Terminé');
  });

  test('the controls, the sizes and what a screen reader hears of a resize and a move are in French', async ({
    house,
  }) => {
    await house.tab('home');
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(pane(house)).toHaveAttribute('editing');
    const FR: Partial<Record<Size, string>> = {s: 'Petit', w: 'Large', l: 'Grand', row: 'Pleine largeur'};
    const start = (await sizeOf(house, ITEM())) as Size;
    await expect(handle(house, ITEM())).toHaveAccessibleName(
      new RegExp(`^Changer la taille de .+, actuellement ${FR[start]}$`),
    );
    await handle(house, ITEM()).click();
    await expect(live(house)).toHaveText(new RegExp(`, ${FR[nextOf(ITEM_SIZES(), start)]!.toLowerCase()}$`));
    await menuButton(house, ITEM()).click();
    const list = menu(house, ITEM());
    await expect(list).toHaveAccessibleName(/^Options de /);
    await expect(list.getByRole('menuitem')).toHaveText(['Déplacer plus tôt', 'Déplacer plus tard', 'Retirer']);
    await expect(list.getByRole('menuitemradio')).toHaveText(ITEM_SIZES().map(size => FR[size]!));
    await list.getByRole('menuitem', {name: 'Déplacer plus tôt'}).click();
    await expect(live(house)).toContainText(', position ');
  });
});
