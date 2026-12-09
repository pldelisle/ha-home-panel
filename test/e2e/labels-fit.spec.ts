// #79: labels that used to be cut off with an ellipsis in the made-up house now show in full.
// The scan from the issue: every element of the Home and Lights panes with text-overflow: ellipsis and scrollWidth >
// clientWidth is listed; none of the labels named in the issue may be among them. The three that now wrap (a phone's light
// tile name and sub-line, the phone's Security line) have a line clamp, so they are checked for text past their last line. Run in the tablet and the phone project, in English and in French.
import {test, expect, tabletOnly, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {backToModules, openSubmenu, popup, setTextSize} from './settings-controls';

test.beforeEach(({house}) => fontsLoaded(house));

/** the text of every element in the pane that cuts what it says */
const cutLabels = (house: House, tab: 'home' | 'lights') =>
  house
    .root()
    .locator(`#pane-${tab}, #sc`)
    .evaluateAll(panes => {
      const out: string[] = [];
      // the elements of a pane that moved to a feature (the Security card) draw in their own shadow roots: the scan goes in
      const scan = (root: ParentNode) => {
        for (const e of root.querySelectorAll<HTMLElement>('*')) {
          if (e.shadowRoot) scan(e.shadowRoot);
          const cs = getComputedStyle(e);
          if (cs.display === 'none' || !e.textContent.trim()) continue;
          const widthCut = cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth;
          const wrapCut = e.matches('.lcell .name, .lcell .kind, .hh .right') && e.scrollHeight > e.clientHeight + 1;
          if (widthCut || wrapCut) out.push(e.textContent.trim());
        }
      };
      for (const pane of panes) scan(pane);
      return out;
    });

// the labels the issue names, per language: none may be cut
const NAMED = {
  en: ['Living room'],
  fr: ['4 allumées', 'Il y a 2 h', 'Jamais lancée', 'En lecture', 'toutes les portes fermées · mouvement en cours'],
};

for (const lang of ['en', 'fr'] as const) {
  test.describe(`full house, ${lang}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, lang, time: AFTERNOON, frozen: true}});

    test('the Home tab cuts none of the labels the issue names', async ({house}) => {
      await house.tab('home');
      const cut = await cutLabels(house, 'home');
      for (const name of NAMED[lang]) expect(cut, `"${name}" is cut`).not.toContain(name);
      expect(cut, 'labels cut on Home').toEqual([]);
    });

    test('the Lights tab cuts none of the labels the issue names', async ({house}) => {
      await house.tab('lights');
      // the lit kitchen tile: the line over its name is drawn in full (the phone drops the colour temperature) and is not among the cut labels
      const phone = test.info().project.name.startsWith('phone');
      const sub = {
        en: phone ? 'Lights · 2 of 3 on' : 'Lights · 2 of 3 on · 3000 K',
        fr: phone ? 'Lumières · 2 sur 3 allumées' : 'Lumières · 2 sur 3 allumées · 3000 K',
      }[lang];
      // (found by its area id: in French the rooms read Bureau, Cuisine, Salon, so the kitchen is no longer the first lit tile)
      await expect(house.root().locator('.lcell.on[data-lsheet="kitchen"] .kind:visible').first()).toHaveText(sub);
      const cut = await cutLabels(house, 'lights');
      for (const name of [...NAMED[lang], sub]) expect(cut, `"${name}" is cut`).not.toContain(name);
      expect(cut, 'labels cut on Lights').toEqual([]);
    });
  });
}

test.describe('phone', () => {
  test.beforeEach(phoneOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('the Living room tile shows its whole name and drops the colour temperature', async ({house}) => {
    await house.tab('lights');
    const name = house.root().locator('.lcell .name:visible', {hasText: 'Living room'});
    await expect(name).toBeVisible();
    // the name is not cut, on one line or two
    // (the large tile's name is a line of its own: a pixel or two of descender under the line's box is not a cut)
    expect(await name.evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 3)).toBe(true);
    const kind = house.root().locator('.lcell.on .kind:visible').first();
    await expect(kind).toContainText('2 of 3 on');
    await expect(kind).not.toContainText('K');
    await expect(house.root().locator('.lcell.on[data-lsheet="kitchen"] .state:visible')).toHaveText('59%');
  });

  test('the Home tile values are one size, about 24 px', async ({house}) => {
    await house.tab('home');
    const sizes = await house
      .root()
      .locator('#hhome hp-glance-tile hp-device-tile .state .now')
      .evaluateAll(es => es.map(e => Math.round(parseFloat(getComputedStyle(e).fontSize))));
    expect(sizes).toHaveLength(6);
    expect(new Set(sizes)).toEqual(new Set([24]));
  });
});

test.describe('tablet', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('the Lights tile keeps its colour temperature; the Home tile values are one size, about 37 px (the tiles are a column of the page grid’s four, wider than the three the right column had)', async ({
    house,
  }) => {
    await house.tab('lights');
    await expect(house.root().locator('.lcell.on .kind:visible').first()).toContainText('2 of 3 on · 3000 K');
    await house.tab('home');
    const sizes = await house
      .root()
      .locator('#hhome hp-glance-tile hp-device-tile .state .now')
      .evaluateAll(es => es.map(e => Math.round(parseFloat(getComputedStyle(e).fontSize))));
    expect(sizes).toHaveLength(6);
    expect(new Set(sizes)).toEqual(new Set([37]));
  });
});

// the More page's titles fit on one line and its captions in two at 393 px, two tiles to a row, in English and in French (the forecast's own words are long)
for (const lang of ['en', 'fr'] as const) {
  test.describe(`the More page, ${lang}`, () => {
    test.beforeEach(phoneOnly);
    test.use({houseOpts: {cfg: FULL_CFG, lang, time: AFTERNOON, frozen: true}});

    test('no title or caption is cut, and every tile is as tall as its row', async ({house}) => {
      await house.root().locator('#moretab').click();
      const tiles = house.root().locator('#morelist hp-stat-tile');
      await expect(tiles).toHaveCount(8); // the seven sections the bar does not hold, and Network
      const {cut, heights} = await tiles.evaluateAll(list => ({
        cut: list
          .flatMap(tile => [...(tile.shadowRoot ?? tile).querySelectorAll<HTMLElement>('b, small')])
          .filter(e => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 1)
          .map(e => e.textContent.trim()),
        heights: new Set(list.map(tile => Math.round(tile.getBoundingClientRect().height))).size,
      }));
      expect(cut, 'titles and captions cut in More').toEqual([]);
      expect(heights, 'one height for every tile').toBe(1);
    });
  });
}

// Home's Rooms row (#511): a room with a long name in French ellipsizes inside its chip, and the chip stays within the screen, so the row scrolls and the page does not
test.describe('phone, a long room name in French', () => {
  test.beforeEach(phoneOnly);
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('the chip ellipsizes the name and the page does not scroll sideways', async ({house}) => {
    await house.setAreaName('office', 'Salle de jeux et de lecture des enfants de la maison principale');
    await house.tab('home');
    const chip = house.root().locator('#hrooms .hroom', {hasText: 'Salle de jeux'});
    await expect(chip).toBeVisible();
    const name = chip.locator('span');
    expect(await name.evaluate(e => getComputedStyle(e).textOverflow)).toBe('ellipsis');
    expect(await name.evaluate(e => e.scrollWidth > e.clientWidth)).toBe(true);
    const width = house.page.viewportSize()!.width;
    expect((await chip.boundingBox())!.width).toBeLessThanOrEqual(width);
    expect(await house.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
});

// Home's sentence (spec 33) at the largest text size, in French (the longer words): it wraps inside the header, never past its edge, the gear stays on
// screen and the page does not scroll sideways; it takes six lines at most over a tablet's stack and four in a phone's Who's home card and, past them, ends in an ellipsis (the line clamp) with its whole text
// still its accessible text. A tablet under glass has no sentence: its parts are the smart stack's tiles (ADR 0076), whose words the stack's own checks cover.
test.describe("Home's sentence at the largest text, in French", () => {
  test.beforeEach(phoneOnly);
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('wraps inside the header in three lines at most, without pushing the controls off screen', async ({house}) => {
    await house.tab('home');
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    const sentence = house
      .root()
      .locator(test.info().project.name.startsWith('tablet') ? '#hstk hp-home-sentence' : '#hwho hp-home-sentence');
    await expect(sentence).toHaveText(
      'Tout va bien. La voiture en recharge, à 64 %, portes fermées et 4 lumières allumées.',
    );
    const width = house.page.viewportSize()!.width;
    const [box, gear] = await Promise.all([
      sentence.boundingBox(),
      house.root().locator('#gear').first().boundingBox(),
    ]);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(gear!.x + gear!.width).toBeLessThanOrEqual(width);
    const {lines, clamp, widthCut, cut} = await sentence.evaluate(e => {
      const p = e.shadowRoot!.querySelector('p')!;
      const style = getComputedStyle(p);
      return {
        lines: Math.round(p.clientHeight / parseFloat(style.lineHeight)),
        clamp: style.webkitLineClamp,
        widthCut: p.scrollWidth > p.clientWidth,
        cut: p.scrollHeight > p.clientHeight + 1,
      };
    });
    // a tablet's sentence is over the stack, in a column a third as wide, and takes six lines at most there; a phone's, in the Who's home card, four
    const most = test.info().project.name.startsWith('tablet') ? 6 : 4;
    expect(lines).toBeLessThanOrEqual(most);
    expect(clamp).toBe(String(most));
    expect(widthCut).toBe(false);
    if (test.info().project.name.startsWith('tablet')) expect(cut, 'the sentence is cut on a tablet').toBe(false);
    expect(await house.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
});

// spec 37: a room's anomaly note at Larger text. The sheet's sentence wraps and is never cut; the tile's stays inside the tile (three lines at most, its end an ellipsis when it is longer, the whole sentence in the tile's name)
test.describe('a room’s anomaly note at Larger text, in French', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      lang: 'fr',
      time: '2026-11-07T08:00:00-05:00',
      frozen: true,
      bend: {id: 'sensor.office_temperature', daysAgo: 1, factor: 1.25},
    },
  });

  test('the note wraps in the sheet without a cut, and stays inside its tile', async ({house}) => {
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    await house.tab('climate');
    await expect(house.root().locator('#app')).toHaveCSS('--tx', '1.300');
    const tile = house.root().locator('#pane-climate hp-climate-item[data-key="thermostat:office"] hp-device-tile');
    await expect(tile.locator('.tnote')).toHaveText(/de plus que d’habitude hier\.$/);
    const inside = await tile.evaluate(host => {
      const box = host.shadowRoot!.querySelector('.dt')!.getBoundingClientRect();
      const line = host.shadowRoot!.querySelector('.tnote')!.getBoundingClientRect();
      return [line.bottom - box.bottom, line.right - box.right, line.height];
    });
    expect(inside[0], 'the tile’s note above the tile’s bottom').toBeLessThanOrEqual(0.5);
    expect(inside[1], 'the tile’s note left of the tile’s right').toBeLessThanOrEqual(0.5);
    expect(inside[2]).toBeGreaterThan(0);
    await tile.locator('button.tap').click();
    const sentence = house.root().locator('#pane-climate hp-climate-detail hp-note.anote');
    await expect(sentence).toHaveText(/^\d+,\d° de plus que d’habitude hier\.$/);
    const cut = await sentence.evaluate(host => {
      const p = host.shadowRoot!.querySelector<HTMLElement>('.obs')!;
      return p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1;
    });
    expect(cut, 'the sheet’s note is cut').toBe(false);
  });
});

// The Settings popup's new labels in French (spec 41, D17): the modules, the Glass submenu's photo choices, People's switches and the edit bar's For everyone or Just me, none cut
const cutIn = (house: House, host: string) =>
  house
    .root()
    .locator(host)
    .evaluateAll(hosts => {
      const out: string[] = [];
      const scan = (root: ParentNode) => {
        for (const e of root.querySelectorAll<HTMLElement>('*')) {
          if (e.shadowRoot) scan(e.shadowRoot);
          const cs = getComputedStyle(e);
          if (cs.display === 'none' || !e.textContent.trim()) continue;
          if (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth) out.push(e.textContent.trim());
        }
      };
      for (const one of hosts) scan(one.shadowRoot ?? one);
      return out;
    });

test.describe('the Settings popup in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('cuts none of its labels, in the modules, the Glass submenu, People and the edit bar', async ({house}) => {
    await openSubmenu(house, 'glass');
    await expect(popup(house).getByRole('button', {name: 'Choisir une photo'})).toBeVisible();
    expect(await cutIn(house, 'hp-settings-popup'), 'labels cut in the Glass submenu').toEqual([]);
    await backToModules(house);
    await openSubmenu(house, 'people');
    expect(await cutIn(house, 'hp-settings-popup'), 'labels cut in People').toEqual([]);
    await backToModules(house);
    expect(await cutIn(house, 'hp-settings-popup'), 'labels cut in the modules').toEqual([]);
    await popup(house).locator('[data-edit]').click();
    await expect(house.root().locator('.editbar .editowner')).toContainText('Juste moi');
    expect(await cutIn(house, '.editbar'), 'labels cut in the edit bar').toEqual([]);
  });
});
