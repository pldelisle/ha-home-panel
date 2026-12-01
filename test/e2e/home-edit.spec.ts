// Edit mode on Home (spec 40, ticket C6, the tracer): an admin holds a finger on Home for 800 ms, or picks "Edit this page" in the Settings popup; the items wobble (a dashed outline under Reduce Motion, which
// every spec here runs with unless it says otherwise), a drag or an arrow key moves one, Done leaves, and the order is saved for the house under `layouts.home.<class>`. Driven as a person drives it, with the pointer and
// the keys; what is read back is the page, the live region and the system data the harness logs. The clock is the page's own, so "800 ms" is `runFor`.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {callsMessage, OFFICE_TILE} from './lights';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name === 'phone' ? 'phone' : 'tablet');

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
  await holdOn(house, 'card:people', 900);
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
    await holdOn(house, 'card:people', 700);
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
    await button.scrollIntoViewIfNeeded();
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
    const at = await centre(house, 'card:people');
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
    const at = await centre(house, 'card:people');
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
    await house.tab('lights');
    await house.root().locator('#gear').click();
    await expect(house.root().locator('[data-edit]')).toHaveCount(0);
  });

  test.describe('as someone who is not an admin', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false}});

    test('a hold, a right click and the Settings popup do nothing', async ({house}) => {
      await house.tab('home');
      await holdOn(house, 'card:people', 1_500);
      await house.page.mouse.up();
      await expect(pane(house)).not.toHaveAttribute('editing');
      const at = await centre(house, 'card:people');
      await house.page.mouse.click(at.x, at.y, {button: 'right'});
      await expect(pane(house)).not.toHaveAttribute('editing');
      await house.root().locator('#gear').click();
      await expect(house.root().locator('#setpop')).toBeVisible();
      await expect(house.root().locator('[data-edit]')).toHaveCount(0);
    });
  });

  test('a hold and a slide on the Lights tab never enter edit mode, and the slide still dims the room', async ({
    house,
  }) => {
    await house.tab('lights');
    const tile = house.root().locator(`${OFFICE_TILE}:visible`);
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
    await expect(pane(house)).not.toHaveAttribute('editing');
    // and a hold that rests on a tile of another tab enters nothing either
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.clock.runFor(1_500);
    await house.page.mouse.up();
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
    const at = await centre(house, 'card:people');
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
    const people = house.root().locator('#hhome > [data-key="card:people"]');
    await expect(people).toHaveAttribute('tabindex', '0');
    await expect(people).toHaveAttribute('aria-label', "Who's home");
    await expect(people.locator('hp-who-card')).toHaveAttribute('inert');
    // the Rooms title is no item
    const heading = house.root().locator('#hhome > [data-key="heading:rooms"]');
    if (await heading.count()) await expect(heading).not.toHaveAttribute('tabindex');
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(people).not.toHaveAttribute('tabindex');
    await expect(people.locator('hp-who-card')).not.toHaveAttribute('inert');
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

  test('a drag saves the new order for the house under layouts.home, and every item keeps its size', async ({
    house,
  }) => {
    await house.tab('home');
    const before = await items(house);
    await enter(house);
    await drag(house, 'card:people', 'card:weather');
    const after = await items(house);
    // the item is put where the weather card was, which gives way: everything else keeps its order and its size
    const people = before.find(i => i.key === 'card:people')!;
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
    await drag(house, 'card:people', 'card:weather');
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
    const people = house.root().locator('#hhome > [data-key="card:people"]');
    await people.focus();
    await house.page.keyboard.press('ArrowLeft');
    const at = before.indexOf('card:people');
    const moved = [...before];
    moved.splice(at - 1, 0, ...moved.splice(at, 1));
    await expect.poll(() => keys(house)).toEqual(moved);
    await expect(people).toBeFocused();
    await expect(live(house)).toHaveText(`Who's home, position ${at} of ${before.length}`);
    await expect.poll(() => (lastSave(house) as {value: unknown} | undefined)?.value).toBeTruthy();
  });

  test('Done, Escape, another section and three minutes without a touch each leave, and nothing is discarded', async ({
    house,
  }) => {
    await house.tab('home');
    await enter(house);
    await drag(house, 'card:people', 'card:weather');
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
    await house.root().locator('#gear').click();
    await house.root().locator('[data-sleep]').click();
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
    await drag(house, 'card:people', 'card:weather');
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
    const a = await centre(house, 'card:people');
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
});
