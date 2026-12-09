// <hp-device-tile> (spec 30 ticket A4, ADR 0044), on the harness's kit page: its anatomy and what it gives up as it shrinks, what it is to a screen
// reader (a button, a group, a slider), the slide by pointer and by keyboard, the wash, the object set as one lazy chunk, French, Material, and axe.
// The pure rules are test/unit/ui/device-tile-view.test.ts and tile-slide.test.ts; the baselines are visual/device-tile.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, type House} from './fixtures';
import {forget, heard, openKit, tile} from './device-tile';
import {AFTERNOON, FULL_CFG} from './houses';
import {callData, callsMessage, OFFICE_TILE} from './lights';

const OBJECTS_CHUNK = /\/panel\/chunks\/objects-/;

test('the twenty-three drawings are one lazy chunk: Home’s summary tiles fetch it once, and the kit’s tiles ask for no more', async ({
  house,
}) => {
  // the Home page's summary tiles each draw an object, so the set is asked for once there
  await expect(house.root().locator('#hhome hp-device-tile .obj').first()).toBeAttached();
  expect(
    house.chunkRequests.filter(u => OBJECTS_CHUNK.test(u)),
    'chunks asked for on the Home page',
  ).toHaveLength(1);
  const kit = await openKit(house);
  // the kit page is a page of its own: one more load, one more request, and the twenty-three tiles on it ask for it once between them
  const asked = house.chunkRequests.filter(u => OBJECTS_CHUNK.test(u));
  expect(asked, 'the object set is asked for once a page, whatever the number of tiles').toHaveLength(2);
  await expect(kit.locator('.row[data-kit="objects"] hp-device-tile')).toHaveCount(23);
  for (const t of await kit.locator('.row[data-kit="objects"] hp-device-tile').all())
    await expect(t.locator('.obj')).toBeVisible();
  expect(house.chunksWith('class="sh"')).toHaveLength(2); // the one set, once for each of the two pages
});

test.describe('what it is to a screen reader', () => {
  test('a tile that acts is a button named for the device and its state, and says where it leads by its kind', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const button = kit.getByRole('button', {name: 'Front door, Unlocked'});
    await expect(button).toHaveCount(1);
    await expect(button).toHaveAttribute('aria-description', 'Door');
    // its words are not read twice: the button's name holds them, and the drawn text is hidden from the tree
    await expect(tile(kit, '[data-state="rest"]').locator('.who')).toHaveAttribute('aria-hidden', 'true');
  });

  test('a tile that only shows is a named group, and an unreachable one says so and refuses a tap', async ({house}) => {
    const kit = await openKit(house);
    await expect(kit.getByRole('group', {name: 'Basement, Leak'})).toHaveCount(1);
    const gone = kit.getByRole('button', {name: 'Hallway, Unavailable'});
    await expect(gone).toHaveAttribute('aria-disabled', 'true');
    await gone.click({force: true});
    expect((await heard(house)).filter(e => e.type === 'tile-tap')).toEqual([]);
  });

  test('a tile that slides is also a slider with the name of the device and its state as the value’s text', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const slider = tile(kit, '#slide-tile').getByRole('slider', {name: 'Office'});
    await expect(slider).toHaveAttribute('aria-valuemin', '0');
    await expect(slider).toHaveAttribute('aria-valuemax', '100');
    await expect(slider).toHaveAttribute('aria-valuenow', '40');
    await expect(slider).toHaveAttribute('aria-valuetext', '40 %');
  });

  test('a slider whose state has no number says its percent, and one that cannot be reached is named once', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const word = tile(kit, '#word-tile').getByRole('slider', {name: 'Shade'});
    await expect(word).toHaveAttribute('aria-valuetext', '50 %');
    // acts, slides and unreachable: the button says it, and the tile is not a group too
    await expect(kit.getByLabel('Den, Unavailable')).toHaveCount(1);
    await expect(tile(kit, '#gone-tile').getByRole('button', {name: 'Den, Unavailable'})).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(tile(kit, '#gone-tile').getByRole('slider')).toHaveCount(0);
  });

  test('the owner’s controls are not inside the button, and a press on them is theirs', async ({house}) => {
    const kit = await openKit(house);
    const big = tile(kit, '[data-size="200x240"]');
    await big.getByRole('button', {name: 'Warmer'}).click();
    expect(await heard(house)).toEqual([{type: 'control', label: '+'}]);
  });
});

test.describe('what it gives up as it shrinks', () => {
  // [size, kind line, object, controls] as spec 30 says: controls under 230 px of height, the object under 180 px of width, the kind line under 130 px of height
  const CASES: Array<[string, boolean, boolean, boolean]> = [
    ['120x120', false, false, false],
    ['150x150', true, false, false],
    ['175x175', true, false, false], // a phone's two-column tile
    ['179x229', true, false, false], // one pixel under both
    ['180x230', true, true, true], // and at both
    ['200x200', true, true, false],
    ['200x240', true, true, true],
    ['340x170', true, true, false],
    ['175x340', true, false, true],
  ];
  for (const [size, kind, object, controls] of CASES)
    test(`${size}: kind line ${kind ? 'shown' : 'gone'}, object ${object ? 'shown' : 'gone'}, controls ${controls ? 'shown' : 'gone'}`, async ({
      house,
    }) => {
      const kit = await openKit(house);
      const t = tile(kit, `[data-size="${size}"]`);
      const part = (selector: string) => expect(t.locator(selector).first());
      await (kind ? part('.kind').toBeVisible() : part('.kind').toBeHidden());
      await (object ? part('.obj').toBeVisible() : part('.obj').toBeHidden());
      await (controls ? part('button.mini').toBeVisible() : part('button.mini').toBeHidden());
      // the name and the state are never dropped
      await expect(t.locator('.name')).toBeVisible();
      await expect(t.locator('.state')).toBeVisible();
    });

  test('it is a size container, and its type scales from its short side with a floor', async ({house}) => {
    const kit = await openKit(house);
    const type = (size: string) =>
      tile(kit, `[data-size="${size}"]`).evaluate(el => ({
        container: getComputedStyle(el).containerType,
        state: parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.state')!).fontSize),
        badge: el.shadowRoot!.querySelector('.badge')!.getBoundingClientRect().width,
      }));
    const small = await type('120x120');
    const mid = await type('200x200');
    const tall = await type('175x340');
    expect(small.container).toBe('size');
    // the sketch's tile: a 200 px square has a 30 px state and a 42 px badge
    expect(mid.state).toBeCloseTo(30, 0);
    expect(mid.badge).toBeCloseTo(42, 0);
    // the floors: a small tile does not go below 22 px of state or a 36 px badge
    expect(small.state).toBeGreaterThanOrEqual(22);
    expect(small.badge).toBeGreaterThanOrEqual(36);
    // a tall tile scales by its short side (its width), so a narrower one is smaller than the square, and a phone's 175 px tile has about 26 px of state
    expect(tall.state).toBeLessThan(mid.state);
    expect(tall.state).toBeCloseTo(26, 0);
    expect(tall.badge).toBeCloseTo(37, 0);
  });
});

test.describe('the wash', () => {
  test('is absent at rest, a diagonal for a state of two, and a fill from the left sized to the level', async ({
    house,
  }) => {
    const kit = await openKit(house);
    await expect(tile(kit, '[data-state="rest"]').locator('.wash')).toHaveCount(0);
    await expect(tile(kit, '[data-state="level at rest"]').locator('.wash')).toHaveCount(0);
    // the diagonal is the glass recipe's (ADR 0042): a gradient on the tile's own surface, with no element of its own
    await expect(tile(kit, '[data-state="on"]').locator('.wash')).toHaveCount(0);
    const surface = tile(kit, '[data-state="on"]').locator('.dt');
    expect(await surface.evaluate(el => getComputedStyle(el).backgroundImage)).toContain('linear-gradient(135deg');
    const t = tile(kit, '[data-state="level"]');
    const fill = t.locator('.wash.fill');
    const [whole, part] = await Promise.all([t.boundingBox(), fill.boundingBox()]);
    expect(part!.width / whole!.width).toBeCloseTo(0.64, 1);
    expect(part!.x).toBeCloseTo(whole!.x, 0);
    // the fill is painted in the tile's tone, not clear: the surface's own mirror must not reset the host's
    expect(await fill.evaluate(el => getComputedStyle(el).backgroundColor)).not.toMatch(
      /^(transparent|rgba\(0, 0, 0, 0\))$/,
    );
  });

  test('takes the tone’s colour, and a tile that needs a look with no tone of its own takes the warning’s', async ({
    house,
  }) => {
    const kit = await openKit(house);
    // what the glass recipe reads off the host: the computed value of the two properties, and of the tone behind the surface
    const mirror = (selector: string) =>
      tile(kit, selector).evaluate(el => {
        const s = getComputedStyle(el);
        return {
          tone: s.getPropertyValue('--hp-tone').trim(),
          wash: s.getPropertyValue('--hp-wash').trim(),
          surface: s.getPropertyValue('--hp-surface-tone').trim(),
          attr: el.getAttribute('data-hp-tone'),
        };
      });
    const light = await mirror('[data-tone="light"]');
    expect(light.attr).toBe('light');
    expect(light.tone).toMatch(/^(#f5aa3c|rgba\(245, 170, 60)/i); // the token as the stylesheet wrote it
    expect(light.wash).toBe('100%');
    // the knob is registered with the document (glass-properties.ts), so it computes as a colour; the mirror is the token's text
    expect(light.surface).toMatch(/^(#f5aa3c|rgba\(245, 170, 60)/i);
    const neutral = await mirror('[data-tone="neutral"]');
    expect(neutral).toMatchObject({wash: '0%', surface: 'transparent'});
    expect(neutral.tone).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/); // a registered colour computes transparent as rgba(0, 0, 0, 0)
    const attention = await mirror('[data-state="attention, no tone"]');
    expect(attention.attr).toBe('warn');
    expect(attention.wash).toBe('100%');
    expect(attention.tone).not.toBe('transparent');
    // the fill is the tile's own: the recipe's diagonal is switched off for it
    expect((await mirror('[data-state="level"]')).wash).toBe('0%');
    // an owner's `style=` on the tag does not wipe them: they come from the tag's attributes, not its inline style
    const survives = await tile(kit, '[data-tone="light"]').evaluate(async el => {
      el.setAttribute('style', 'width: 200px; height: 200px');
      await (el as unknown as {updateComplete: Promise<boolean>}).updateComplete;
      return getComputedStyle(el).getPropertyValue('--hp-wash').trim();
    });
    expect(survives).toBe('100%');
  });

  test('the state word is always shown, whatever the tone', async ({house}) => {
    const kit = await openKit(house);
    for (const t of await kit.locator('.row[data-kit="tones"] hp-device-tile').all())
      await expect(t.locator('.state')).not.toHaveText('');
  });
});

test.describe('the slide', () => {
  // a pointer slide on the one tile made for it: 220 px wide, at 40 %
  const slide = async (house: House, dx: number, dy: number, steps = 12) => {
    const kit = house.root().locator('#kit');
    // the kit page scrolls: the tile is far down it, and the mouse works in the viewport
    await tile(kit, '#slide-tile').scrollIntoViewIfNeeded();
    const box = (await tile(kit, '#slide-tile').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.page.mouse.move(x + dx, y + dy, {steps});
    await house.page.mouse.up();
  };

  test('a tap says so once and moves no level', async ({house}) => {
    const kit = await openKit(house);
    await tile(kit, '#slide-tile').click();
    expect(await heard(house)).toEqual([{type: 'tile-tap', id: 'slide-tile'}]);
  });

  test('a sideways slide sets the level, step by step and once at the end, and is no tap', async ({house}) => {
    const kit = await openKit(house);
    await slide(house, 66, 2);
    const events = await heard(house);
    expect(events.filter(e => e.type === 'tile-tap')).toEqual([]);
    const inputs = events.filter(e => e.type === 'level-input');
    const changes = events.filter(e => e.type === 'level-change');
    expect(inputs.length).toBeGreaterThan(1);
    expect(changes).toHaveLength(1);
    // 66 px of a 220 px tile is 30 %, less what it took to decide the slide (10 px, 4.5 %)
    expect(changes[0].level!).toBeGreaterThan(0.6);
    expect(changes[0].level!).toBeLessThan(0.7);
    const slider = tile(kit, '#slide-tile').getByRole('slider');
    await expect(slider).toHaveAttribute('aria-valuenow', String(Math.round(changes[0].level! * 100)));
    // the fill followed, and the state word says the same
    await expect(tile(kit, '#slide-tile').locator('.state .now')).toHaveText(
      `${Math.round(changes[0].level! * 100)} %`,
    );
    const [whole, fill] = await Promise.all([
      tile(kit, '#slide-tile').boundingBox(),
      tile(kit, '#slide-tile').locator('.wash.fill').boundingBox(),
    ]);
    expect(fill!.width / whole!.width).toBeCloseTo(changes[0].level!, 1);
  });

  test('a slide to the left lowers the level, and the ends hold at 0 and 100', async ({house}) => {
    const kit = await openKit(house);
    await slide(house, -400, 0);
    let changes = (await heard(house)).filter(e => e.type === 'level-change');
    expect(changes.at(-1)!.level).toBe(0);
    await forget(house);
    await slide(house, 600, 0);
    changes = (await heard(house)).filter(e => e.type === 'level-change');
    expect(changes.at(-1)!.level).toBe(1);
    await expect(tile(kit, '#slide-tile').getByRole('slider')).toHaveAttribute('aria-valuenow', '100');
  });

  test('after a slide, Enter on the tile’s button is a tap', async ({house}) => {
    const kit = await openKit(house);
    await slide(house, 60, 0);
    expect((await heard(house)).filter(e => e.type === 'level-change')).toHaveLength(1);
    await forget(house);
    await tile(kit, '#slide-tile').getByRole('button').focus();
    await house.page.keyboard.press('Enter');
    expect((await heard(house)).map(e => e.type)).toEqual(['tile-tap']);
    // and Space, the same
    await forget(house);
    await house.page.keyboard.press('Space');
    expect((await heard(house)).map(e => e.type)).toEqual(['tile-tap']);
  });

  test('after a cancelled tap (10 px down), Enter is a tap too', async ({house}) => {
    const kit = await openKit(house);
    await slide(house, 0, 10, 3);
    expect(await heard(house)).toEqual([]);
    await tile(kit, '#slide-tile').getByRole('button').focus();
    await house.page.keyboard.press('Enter');
    expect((await heard(house)).map(e => e.type)).toEqual(['tile-tap']);
  });

  test('the owner’s <hp-stepper> in the controls is theirs: pressing its + starts no slide and is no tap', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const t = tile(kit, '#stepper-tile');
    await t.scrollIntoViewIfNeeded();
    await t.getByRole('button', {name: 'More'}).click();
    // a slow press, with the pointer moving a little, as a finger does
    const box = (await t.getByRole('button', {name: 'More'}).boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await house.page.mouse.down();
    await house.page.mouse.move(box.x + box.width / 2 + 14, box.y + box.height / 2, {steps: 4});
    await house.page.mouse.up();
    const events = await heard(house);
    expect(events.filter(e => e.type === 'level-input' || e.type === 'level-change' || e.type === 'tile-tap')).toEqual(
      [],
    );
    expect(events.filter(e => e.type === 'control').every(e => e.level === 45)).toBe(true);
    expect(events.some(e => e.type === 'control')).toBe(true);
  });

  test('a button in the aside gets the press, not the tile: no tap, no slide', async ({house}) => {
    const kit = await openKit(house);
    const t = tile(kit, '#stepper-tile');
    await t.scrollIntoViewIfNeeded();
    await t.getByRole('button', {name: 'Battery'}).click();
    expect(await heard(house)).toEqual([{type: 'control', label: 'aside'}]);
    // and a slide that starts on it moves no level
    await forget(house);
    const box = (await t.getByRole('button', {name: 'Battery'}).boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await house.page.mouse.down();
    await house.page.mouse.move(box.x - 60, box.y + box.height / 2, {steps: 6});
    await house.page.mouse.up();
    expect((await heard(house)).filter(e => e.type !== 'control')).toEqual([]);
  });

  test('the fill stays where a slide left it until the owner’s level comes, and a slide is vertical-pan only', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const t = tile(kit, '#word-tile');
    // no owner here sets the level back: the tile holds what the hand left for a moment, not snapping to 0.5
    await t.scrollIntoViewIfNeeded();
    const box = (await t.boundingBox())!;
    await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await house.page.mouse.down();
    await house.page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, {steps: 8});
    await house.page.mouse.up();
    const fill = await t.locator('.wash.fill').boundingBox();
    expect(fill!.width / box.width).toBeGreaterThan(0.6);
    const [slidesY, restsY] = await Promise.all([
      t.evaluate(el => getComputedStyle(el.shadowRoot!.querySelector('.dt')!).touchAction),
      tile(kit, '[data-state="on"]').evaluate(el => getComputedStyle(el.shadowRoot!.querySelector('.dt')!).touchAction),
    ]);
    expect(slidesY).toBe('pan-y');
    expect(restsY).toBe('manipulation');
  });

  test('a move of 9 px is still a tap; 10 px is not', async ({house}) => {
    await openKit(house);
    await slide(house, 9, 0, 3);
    expect((await heard(house)).map(e => e.type)).toEqual(['tile-tap']);
    await forget(house);
    await slide(house, 0, 10, 3);
    expect(await heard(house), 'ten pixels cancel the tap, and a vertical move sets nothing').toEqual([]);
  });

  test('a vertical move is left to the page: no level, no tap, even with a sideways drift', async ({house}) => {
    await openKit(house);
    await slide(house, 12, 60);
    expect(await heard(house)).toEqual([]);
  });

  test('the slider takes the arrow keys, Home, End and the page keys, and the owner’s level comes back to the tile', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const slider = tile(kit, '#slide-tile').getByRole('slider');
    await slider.focus();
    const expectKey = async (key: string, percent: number) => {
      await forget(house);
      await slider.press(key);
      await expect(slider).toHaveAttribute('aria-valuenow', String(percent));
      expect((await heard(house)).filter(e => e.type === 'level-change').map(e => e.level)).toEqual([percent / 100]);
    };
    await expectKey('ArrowRight', 45);
    await expectKey('ArrowUp', 50);
    await expectKey('ArrowLeft', 45);
    await expectKey('ArrowDown', 40);
    await expectKey('PageUp', 50);
    await expectKey('PageDown', 40);
    await expectKey('End', 100);
    await expectKey('Home', 0);
    // a key that is not the slider's does nothing
    await forget(house);
    await slider.press('a');
    expect(await heard(house)).toEqual([]);
  });

  test('a tile with a tap and a slide has two stops: the button, then the slider', async ({house}) => {
    const kit = await openKit(house);
    const t = tile(kit, '#slide-tile');
    await t.getByRole('button').focus();
    await house.page.keyboard.press('Tab');
    await expect(t.getByRole('slider')).toBeFocused();
    // Enter on the button is a tap
    await forget(house);
    await house.page.keyboard.press('Shift+Tab');
    await house.page.keyboard.press('Enter');
    expect((await heard(house)).map(e => e.type)).toEqual(['tile-tap']);
  });

  // a state that changes from outside (the store); one a hand sets is the preview, which changes at once (below)
  test('a new state fades in over the old one, and Reduce Motion swaps it', async ({house}) => {
    const kit = await openKit(house);
    const was = tile(kit, '#slide-tile').locator('.state .was');
    const setState = (state: string) =>
      tile(kit, '#slide-tile').evaluate(async (el, s) => {
        (el as unknown as {state: string}).state = s;
        await (el as unknown as {updateComplete: Promise<boolean>}).updateComplete;
        return {
          was: el.shadowRoot!.querySelector('.state .was')?.textContent,
          now: el.shadowRoot!.querySelector('.state .now:not(.was)')?.textContent,
        };
      }, state);
    await setState('45 %');
    await expect(was, 'Reduce Motion is on in this run: no second layer').toHaveCount(0);
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    // the tile's next draw: the old state is still there beside the new one
    const beside = await setState('50 %');
    expect(beside).toEqual({was: '45 %', now: '50 %'});
    await expect(was, 'the old state leaves when its fade ends').toHaveCount(0);
  });

  test('while a hand sets the level, the large state is the level it sets, then the state again', async ({house}) => {
    const kit = await openKit(house);
    const slideTile = tile(kit, '#slide-tile');
    const state = slideTile.locator('.state .now:not(.was)');
    const slider = slideTile.getByRole('slider');
    const level = Number(await slider.getAttribute('aria-valuenow'));
    await slider.focus();
    await slider.press('ArrowRight');
    // the kit's own words for the level (`45%`), not yet the owner's state (`45 %`, this page's)
    await expect(state).toHaveText(`${level + 5}%`);
    // after a moment the tile says the owner's state again
    await expect(state).toHaveText(`${level + 5} %`);
  });
});

test.describe('French', () => {
  test.use({houseOpts: {lang: 'fr'}});
  test('a tile with no kind line of its own says its object’s, and an unreachable one says so, in French', async ({
    house,
  }) => {
    const kit = await openKit(house);
    await expect(tile(kit, '[data-object="garage"]').locator('.kind')).toHaveText('Porte de garage');
    await expect(tile(kit, '[data-object="waterHeater"]').locator('.kind')).toHaveText('Chauffe-eau');
    await expect(kit.getByRole('button', {name: 'Hallway, Indisponible'})).toHaveCount(1);
  });
});

test.describe('English', () => {
  test('a tile with no kind line of its own says its object’s', async ({house}) => {
    const kit = await openKit(house);
    await expect(tile(kit, '[data-object="garage"]').locator('.kind')).toHaveText('Garage door');
    await expect(tile(kit, '[data-object="ceilingLight"]').locator('.kind')).toHaveText('Ceiling light');
  });
});

test.describe('Material', () => {
  test.use({houseOpts: {design: 'material'}});
  test('draws a tonal container: no wash, no rim, no blur, the object shown, primary when on and error when it needs a look', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const look = (selector: string) =>
      tile(kit, selector).evaluate(el => {
        const surface = el.shadowRoot!.querySelector('.dt')!;
        const wash = el.shadowRoot!.querySelector('.wash');
        const s = getComputedStyle(surface);
        return {
          wash: wash ? getComputedStyle(wash).display : 'none',
          shadow: s.boxShadow,
          blur: s.backdropFilter,
          background: s.backgroundColor,
        };
      });
    const rest = await look('[data-state="rest"]');
    const on = await look('[data-state="on"]');
    const attention = await look('[data-state="attention"]');
    for (const v of [rest, on, attention]) {
      expect(v.wash).toBe('none');
      expect(v.shadow).toBe('none');
      expect(v.blur).toBe('none');
    }
    // the tonal roles themselves: the scheme's primary container when on, its error container on attention, and neither at rest
    const role = (name: string) =>
      house.page.evaluate(n => {
        const probe = document.createElement('i');
        probe.style.backgroundColor = `var(${n})`;
        document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!.append(probe);
        const colour = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return colour;
      }, name);
    expect(on.background, 'on is primary-container').toBe(await role('--md-primary-container'));
    expect(attention.background, 'attention is error-container').toBe(await role('--md-error-container'));
    expect(rest.background, 'rest is neither').not.toBe(on.background);
    expect(rest.background, 'rest is neither').not.toBe(attention.background);
    await expect(tile(kit, '[data-state="on"]').locator('.obj')).toBeVisible();
    // a level is a thin track, where Apple has a fill
    await expect(tile(kit, '[data-state="level"]').locator('.track')).toBeVisible();
  });
});

for (const design of ['apple', 'material'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`axe, ${design}, ${theme}`, () => {
      test.use({houseOpts: {design, theme}});
      test('finds nothing serious on the kit page', async ({house}) => {
        await openKit(house);
        const results = await new AxeBuilder({page: house.page}).include([['home-panel', '#kit']]).analyze();
        const blocking = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
        expect(
          blocking.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`),
          'serious or critical findings',
        ).toEqual([]);
      });
    });

// Controls 11 (spec 43): the tile feels like glass. A slide arms with one tick and ticks at each tenth and at both ends; the fill follows a finger at once and glides when
// the level changes from outside; every tappable tile dips the same 0.97 under a finger, never while a slide has begun and never in edit mode. Every spec here runs with
// Reduce Motion unless it says otherwise.
/** a listener on `window` for the `haptic` event, which `felt` reads back: what a hand would have felt */
const listen = (house: House) =>
  house.page.evaluate(() => {
    const w = window as unknown as {felt: string[]};
    w.felt = [];
    window.addEventListener('haptic', e => w.felt.push(String((e as CustomEvent).detail)));
  });
const felt = (house: House) => house.page.evaluate(() => (window as unknown as {felt: string[]}).felt);

/** where the tile is, in the viewport's pixels, scrolled into view first (the kit page scrolls) */
const centreOf = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width};
};

test.describe('it feels like glass: the slide', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});
  const slideKit = async (house: House, dx: number, dy: number, steps = 12) => {
    const kit = house.root().locator('#kit');
    const at = await centreOf(tile(kit, '#slide-tile'));
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.page.mouse.move(at.x + dx, at.y + dy, {steps});
    await house.page.mouse.up();
  };

  test('a slide arms with one tick, then ticks once for each tenth it crosses, never once per pointer move', async ({
    house,
  }) => {
    await openKit(house);
    await listen(house);
    // the tile is at 40 %: 66 px of its 220 is a slide to about 65 %, across the 50 and the 60
    await slideKit(house, 66, 0);
    const changes = (await heard(house)).filter(e => e.type === 'level-change');
    expect(changes).toHaveLength(1);
    const crossed = Math.floor(changes[0].level! * 10) - 4;
    expect(crossed, 'two tenths').toBe(2);
    expect(await felt(house), 'the arming tick, then the 50 and the 60').toEqual(Array(1 + crossed).fill('selection'));
  });

  test('a tap and a vertical move feel nothing: the slide never armed', async ({house}) => {
    const kit = await openKit(house);
    await listen(house);
    await tile(kit, '#slide-tile').click();
    await slideKit(house, 12, 60);
    expect(await felt(house)).toEqual([]);
  });

  test('a slide that stays inside one tenth arms once and ticks no more', async ({house}) => {
    await openKit(house);
    await listen(house);
    // 10 px to decide the slide and 8 more: 4.5 % then 3.6 % of the 220, from 40 % to about 48 %
    await slideKit(house, 18, 0, 6);
    expect(await felt(house)).toEqual(['selection']);
  });

  test('a slide on a light tile arms once, ticks at the tenth it crosses and sends one command', async ({house}) => {
    await house.tab('lights');
    await listen(house);
    // the Lights page is a dashboard of larger tiles (Dashboards 5): the Office is below the fold until it is scrolled to
    const office = house.root().locator(`${OFFICE_TILE}:visible`);
    await office.scrollIntoViewIfNeeded();
    const tileBox = (await office.boundingBox())!;
    const x = tileBox.x + tileBox.width * 0.5;
    const y = tileBox.y + tileBox.height * 0.6;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    // the Office is at 78 %: a tenth of the tile's width on from where the slide was decided is about 86 %, across the 80 alone
    await house.page.mouse.move(x + tileBox.width * 0.12, y, {steps: 12});
    await house.page.mouse.up();
    await house.clock.runFor(1_100);
    const brightness = house.calls.filter(c => /^light\.turn_on .*office_1/.test(c) && /brightness_pct/.test(c));
    expect(brightness, callsMessage(house, 'the lift sends the level once')).toHaveLength(1);
    const pct = Number(callData(brightness[0]).brightness_pct);
    expect(pct).toBeGreaterThan(80);
    expect(pct).toBeLessThan(90);
    expect(await felt(house), 'the arming tick and the 80').toEqual(['selection', 'selection']);
  });
});

test.describe('it feels like glass: the fill', () => {
  test.use({reducedMotion: 'no-preference'});
  const fillOf = (kit: Locator) => tile(kit, '#slide-tile').locator('.wash.fill');
  // the transition the fill's width has: `none` has no width in its list, and no time
  const timing = (fill: Locator) =>
    fill.evaluate(el => {
      const css = getComputedStyle(el);
      const props = css.transitionProperty.split(', ');
      const at = props.includes('width') ? props.indexOf('width') : props.indexOf('all');
      return {
        duration: at < 0 ? '0s' : css.transitionDuration.split(', ')[at],
        ease: css.transitionTimingFunction.split(/, (?![^(]*\))/)[at],
      };
    });

  test('it eases over the morph duration when the level changes from outside, and is fixed to the finger while sliding', async ({
    house,
  }) => {
    const kit = await openKit(house);
    const fill = fillOf(kit);
    const tokens = await house.page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.cssText = 'transition: width var(--motion-morph-ms) var(--motion-standard)';
      document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!.append(probe);
      const css = getComputedStyle(probe);
      const got = {duration: css.transitionDuration, ease: css.transitionTimingFunction};
      probe.remove();
      return got;
    });
    expect(await timing(fill), 'the morph duration on the standard curve').toEqual(tokens);
    expect(tokens.duration).toBe('0.3s');
    // from outside: the owner sets another level, and the fill sets out on a transition of its width over the morph duration. The transition is read
    // from the page's animations, not from the width a frame later: the kit page is thousands of pixels long and WebKit does not run an animation of what
    // is off the screen (it stays pending, and the width reads where it began or already at the end), and even on screen it reads a width it has not
    // yet interpolated in the callback of the frame. A transition of the morph's duration that ends at the level is what a glide is.
    await tile(kit, '#slide-tile').scrollIntoViewIfNeeded();
    const glide = await tile(kit, '#slide-tile').evaluate(async el => {
      const t = el as HTMLElement & {level: number; updateComplete: Promise<unknown>};
      t.level = 0.9;
      await t.updateComplete;
      const wash = t.shadowRoot!.querySelector('.wash.fill')!;
      // asking for the animations brings the style up to date, which is when the transition begins
      const moves = wash.getAnimations().filter(a => (a as CSSTransition).transitionProperty === 'width');
      const duration = moves.map(a => Number(a.effect!.getTiming().duration));
      await Promise.all(moves.map(a => a.finished));
      return {target: t.getBoundingClientRect().width * 0.9, duration};
    });
    expect(glide.duration, 'one transition of the fill’s width, over the morph duration').toEqual([300]);
    const {target} = glide;
    await expect.poll(async () => (await fill.boundingBox())!.width, 'and it ends at the level').toBeCloseTo(target, 0);
    // under the finger: no transition at all
    const at = await centreOf(tile(kit, '#slide-tile'));
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.page.mouse.move(at.x - 40, at.y, {steps: 4});
    await expect(tile(kit, '#slide-tile').locator('.dt')).toHaveClass(/sliding/);
    expect((await timing(fill)).duration).toBe('0s');
    await house.page.mouse.up();
    await expect(tile(kit, '#slide-tile').locator('.dt')).not.toHaveClass(/sliding/);
    expect((await timing(fill)).duration, 'and it eases again once the hand is up').toBe('0.3s');
  });

  test.describe('with Reduce Motion', () => {
    test.use({reducedMotion: 'reduce'});
    test('the fill moves at once', async ({house}) => {
      const kit = await openKit(house);
      expect((await timing(fillOf(kit))).duration).toBe('0s');
    });
  });
});

test.describe('it feels like glass: the press', () => {
  test.use({reducedMotion: 'no-preference'});
  const dt = (kit: Locator) => tile(kit, '#slide-tile').locator('.dt');
  const DIPPED = /^matrix\(0\.97, 0, 0, 0\.97, 0, 0\)$/;

  test('a finger down dips the tile to 0.97, a slide lets it back up, and a lift too', async ({house}) => {
    const kit = await openKit(house);
    const at = await centreOf(tile(kit, '#slide-tile'));
    await expect(dt(kit)).toHaveCSS('transform', 'none');
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await expect(dt(kit)).toHaveClass(/pressing/);
    await expect(dt(kit)).toHaveCSS('transform', DIPPED);
    // the slide begins: not while sliding
    await house.page.mouse.move(at.x + 30, at.y, {steps: 4});
    await expect(dt(kit)).not.toHaveClass(/pressing/);
    await expect(dt(kit)).toHaveCSS('transform', 'none');
    await house.page.mouse.up();
    // a tap dips and comes back
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await expect(dt(kit)).toHaveCSS('transform', DIPPED);
    await house.page.mouse.up();
    await expect(dt(kit)).toHaveCSS('transform', 'none');
  });

  test('a press on the owner’s control, or on a tile nobody can press, dips nothing', async ({house}) => {
    const kit = await openKit(house);
    const t = tile(kit, '#stepper-tile');
    const box = await centreOf(t.getByRole('button', {name: 'Battery'}));
    await house.page.mouse.move(box.x, box.y);
    await house.page.mouse.down();
    await expect(t.locator('.dt')).not.toHaveClass(/pressing/);
    await house.page.mouse.up();
    // a tile that cannot be reached has no press
    const still = tile(kit, '#gone-tile');
    const at = await centreOf(still);
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await expect(still.locator('.dt')).not.toHaveClass(/pressing/);
    await house.page.mouse.up();
  });

  test.describe('under Material', () => {
    test.use({houseOpts: {design: 'material'}});
    test('the press is the state layer’s, not a dip: the tile keeps its size', async ({house}) => {
      const kit = await openKit(house);
      const at = await centreOf(tile(kit, '#slide-tile'));
      await house.page.mouse.move(at.x, at.y);
      await house.page.mouse.down();
      await expect(dt(kit)).toHaveClass(/pressing/);
      await expect(dt(kit)).toHaveCSS('transform', /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
      await house.page.mouse.up();
    });
  });

  test.describe('with Reduce Motion', () => {
    test.use({reducedMotion: 'reduce'});
    test('the tile does not dip', async ({house}) => {
      const kit = await openKit(house);
      const at = await centreOf(tile(kit, '#slide-tile'));
      await house.page.mouse.move(at.x, at.y);
      await house.page.mouse.down();
      await expect(dt(kit)).toHaveClass(/pressing/);
      await expect(dt(kit)).toHaveCSS('transform', 'none');
      await house.page.mouse.up();
    });
  });
});

test.describe('it feels like glass: Home’s tiles and cards', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}, reducedMotion: 'no-preference'});
  const DIPPED = /^matrix\(0\.97, 0, 0, 0\.97, 0, 0\)$/;
  const glance = (house: House) => house.root().locator('#hhome hp-glance-tile hp-device-tile').first();
  // The page's clock stands still: a press held while an expectation waits (a slow runner) would otherwise reach the 800 ms hold, enter edit mode, and the inert, wobbling page dips
  // nothing (nor holds still). A hold is a hold only where a test runs the clock past it.
  test.beforeEach(async ({house}) => {
    // a little ahead, as the page's clock runs on while it is read, and again if a slow runner let it pass that: nothing is pressed yet, so the jump fires nothing of a press
    await expect(async () => house.clock.pauseAt(await house.page.evaluate(() => Date.now() + 500))).toPass();
  });
  const pane = (house: House) => house.root().locator('hp-home-pane');
  const pointer = (target: Locator, type: 'pointerdown' | 'pointerup') =>
    target.evaluate(
      (el, type) =>
        el.dispatchEvent(
          new PointerEvent(type, {bubbles: true, composed: true, button: 0, pointerType: 'touch', pointerId: 7}),
        ),
      type,
    );

  test('a summary tile, a room’s card and a scene pill dip the same amount', async ({house}) => {
    await expect(glance(house)).toBeVisible();
    // the room cards are the tablet's (a phone's rooms are a row of chips)
    const phone = test.info().project.name.startsWith('phone');
    const pressed = [
      ['a summary tile', glance(house).locator('.dt')],
      ['a scene pill', house.root().locator('#hscenes hp-scene-tiles .scenetile').first()],
      ...(phone ? [] : [['a room’s card', house.root().locator('#hhome hp-room-card .rc').first()] as const]),
    ] as const;
    expect(pressed.length).toBe(phone ? 2 : 3);
    for (const [name, target] of pressed) {
      const at = await centreOf(target);
      await house.page.mouse.move(at.x, at.y);
      await house.page.mouse.down();
      await expect(target, `${name} dips`).toHaveCSS('transform', DIPPED);
      // off the tile before the lift, so nothing is pressed for real
      await house.page.mouse.move(2, 2);
      await house.page.mouse.up();
      await expect(target, `${name} comes back`).toHaveCSS('transform', 'none');
    }
  });

  test('a hold still enters edit mode for an admin, and lets the tile up as it does, before the finger lifts', async ({
    house,
  }) => {
    const tileEl = glance(house);
    const at = await centreOf(tileEl);
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await expect(tileEl.locator('.dt')).toHaveClass(/pressing/);
    await house.clock.runFor(900);
    await expect(pane(house)).toHaveAttribute('editing');
    // the finger is still down: the wobble starts from a tile at its size
    await expect(tileEl.locator('.dt')).not.toHaveClass(/pressing/);
    await expect(tileEl.locator('.dt')).toHaveCSS('transform', 'none');
    await house.page.mouse.up();
    await expect(tileEl.locator('.dt')).not.toHaveClass(/pressing/);
    await expect(tileEl.locator('.dt')).toHaveCSS('transform', 'none');
  });

  test('in edit mode a press dips nothing: the wobble is the tile’s own', async ({house}) => {
    const tileEl = glance(house);
    // out of edit mode the same press does dip, so the guard is what holds it back
    await pointer(tileEl.locator('.dt'), 'pointerdown');
    await expect(tileEl.locator('.dt')).toHaveClass(/pressing/);
    await pointer(tileEl.locator('.dt'), 'pointerup');
    await expect(tileEl.locator('.dt')).not.toHaveClass(/pressing/);
    const at = await centreOf(tileEl);
    await house.page.mouse.move(at.x, at.y);
    await house.page.mouse.down();
    await house.clock.runFor(900);
    await house.page.mouse.up();
    await expect(pane(house)).toHaveAttribute('editing');
    await pointer(tileEl.locator('.dt'), 'pointerdown');
    await expect(tileEl.locator('.dt')).not.toHaveClass(/pressing/);
    await expect(tileEl.locator('.dt')).toHaveCSS('transform', 'none');
  });
});
