// The libraries are lazy chunks: the Home tab fetches none (only the tiles' object set), the first tab or sheet that draws a chart fetches ApexCharts once, and
// the Automations tab fetches Mermaid. `house.chunkRequests` lists what the panel asked for under chunks/ and
// `house.chunks` what arrived, with its text, so a library is told by what is inside the chunk, not by a file name
// (names carry a content hash).
import {test, expect, tabletOnly, countAdded, CHUNK_URL, KATEX_CHUNK_URL, type House} from './fixtures';
import {ASK_CFG, askButton, askField, openAsk, withAsk} from './ask';
import {AFTERNOON, FULL_CFG} from './houses';
import {openSettings, popup} from './settings-controls';
import {BEHIND, CURRENT, WHATS_NEW_CHUNK, seen, whatsNewDialog} from './whats-new';

// ApexCharts' export name; the chunk is the only file under chunks/ that has it
const APEX = 'ApexCharts';
// a property of Mermaid's default export that minifying keeps; only Mermaid's core chunk has it. Were Mermaid imported
// statically, its core would be in home-panel.js and the Automations tab would fetch only diagram chunks, without it.
const MERMAID = 'mermaidAPI';

test.beforeEach(tabletOnly);

// Home's summary tiles draw their objects, so Home asks for the object set (device-tile.spec.ts); what these tests are about is the libraries, which Home never asks for
const OBJECTS = /\/chunks\/objects-/;
const libraries = (house: House) => house.chunkRequests.filter(u => !OBJECTS.test(u));

// the library's own <style id="apexcharts-css"> is in the shadow root, the panel's old #apexcss is not, and a tooltip that
// has not been asked for is hidden (opacity 0 comes from the library's stylesheet only)
// the Climate tab draws curves of its own (no library): a sheet with a chart is the first thing that asks for ApexCharts, and the history card opens one
const openClimateHistory = async (house: House) => {
  await house.root().locator('hp-climate-item[data-key="climate:history"] hp-chart-card button.tap').click();
  await expect(house.root().locator('#pane-climate hp-climate-pane hp-sheet')).toHaveAttribute('open', '');
};
const closeClimateSheet = async (house: House) => {
  await house.root().locator('#pane-climate hp-climate-pane hp-sheet .close').click();
  await expect(house.root().locator('#pane-climate hp-climate-pane hp-sheet')).toHaveCount(0);
};

// the Weather page has curves of its own too: the hero's sheet is the one that draws the seven days
const openWeatherSheet = async (house: House) => {
  await house.tab('weather');
  await house.root().locator('#hdash-weather > [data-key="weather:hero"] button.tap').click();
  await expect(house.root().locator('hp-weather-sheet hp-sheet')).toHaveAttribute('open', '');
};

async function expectLibraryStyles(house: House) {
  await expect(house.root().locator('style#apexcharts-css').first()).toBeAttached();
  expect(await house.root().locator('style#apexcharts-css').count(), 'style elements from the library').toBeGreaterThan(
    0,
  );
  await expect(house.root().locator('#apexcss')).toHaveCount(0);
  const tooltip = house.root().locator('#pane-climate .apexcharts-tooltip').first();
  await expect(tooltip).toBeAttached();
  await expect.poll(() => tooltip.evaluate(e => getComputedStyle(e).opacity), 'the hidden tooltip').toBe('0');
}

test.describe('lazy chunks', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  // Climate's page draws its curves itself; the first chart of the library is a sheet's (Energy opens on Now, the live flow alone)
  test('the charts library is fetched when a Climate sheet with a chart opens, not on Home or with the page', async ({
    house,
  }) => {
    // four minutes pass on Home (the idle screen comes at five): a timer that fetched the library later would fire
    await house.clock.runFor(4 * 60_000);
    expect(libraries(house), 'chunks asked for on the Home tab').toEqual([]);

    await house.tab('climate');
    await expect(house.root().locator('hp-climate-item[data-key="climate:house"] hp-chart-card')).toBeVisible();
    expect(libraries(house), 'the page has curves of its own, drawn by no library').toEqual([]);
    await openClimateHistory(house);
    await expect.poll(() => house.chunksWith(APEX), 'chunks holding ApexCharts on the history sheet').toHaveLength(1);
    const [apex] = house.chunksWith(APEX);
    // the chart is drawn, and styled by the stylesheet ApexCharts writes into the shadow root itself: the panel adds none
    await expect(house.root().locator('#pane-climate .apexcharts-canvas').first()).toBeVisible();
    await expectLibraryStyles(house);

    // the second tab with charts reuses it: no further request for the library
    await closeClimateSheet(house);
    await openWeatherSheet(house);
    await expect(house.root().locator('hp-weather-forecast hp-chart .apexcharts-canvas').first()).toBeVisible();
    await expect.poll(() => house.chunksWith(APEX)).toEqual([apex]);
    expect(libraries(house)).toEqual([apex]);
  });

  test('the charts are styled by the library after the panel is rebuilt', async ({house}) => {
    await house.tab('climate');
    await openClimateHistory(house);
    await expect(house.root().locator('#pane-climate .apexcharts-canvas').first()).toBeVisible();
    await expectLibraryStyles(house);
    await closeClimateSheet(house);
    // a profile in French makes Home Assistant hand the panel a new hass; the panel redraws itself, shadow root included
    await house.setLanguage('fr');
    await expect(house.root().locator('#app')).toHaveAttribute('lang', 'fr-CA');
    await house.tab('climate');
    await openClimateHistory(house);
    await expect(house.root().locator('#pane-climate .apexcharts-canvas').first()).toBeVisible();
    await expectLibraryStyles(house);
  });

  test("the Weather hero's sheet, opened first, fetches the library and draws its charts; the page has none", async ({
    house,
  }) => {
    await house.clock.runFor(60_000);
    expect(libraries(house), 'chunks asked for on the Home tab').toEqual([]);
    await house.tab('weather');
    await expect(house.root().locator('#hdash-weather > [data-key="weather:hero"]')).toBeVisible();
    expect(libraries(house), 'the page has curves of its own, drawn by no library').toEqual([]);
    await openWeatherSheet(house);
    await expect.poll(() => house.chunksWith(APEX)).toHaveLength(1);
    // the seven-day chart, drawn in its own <hp-chart> once the library is there
    await expect(house.root().locator('hp-weather-forecast hp-chart .apexcharts-canvas').first()).toBeVisible();
  });

  test('when the chunk cannot be fetched the panel says so, and nothing else breaks', async ({house}) => {
    await house.page.route(CHUNK_URL, r => r.abort());
    await house.tab('climate');
    await openClimateHistory(house);
    await expect(house.root().locator('#toast')).toContainText('Charts library failed to load');
    expect(house.chunksWith(APEX)).toEqual([]);
    await closeClimateSheet(house);
    await house.tab('home');
  });

  test('a Weather sheet reopened while the chunk is still loading is drawn once', async ({house}) => {
    // hold the chunk back, open the hero's sheet, close it and open it again, then let the chunk through
    let release!: () => void;
    const gate = new Promise<void>(resolve => (release = resolve));
    await house.page.route(CHUNK_URL, async r => {
      await gate;
      await r.continue();
    });
    // count the charts the panel draws: a chart that drew after its element left would add a canvas
    const drawn = await countAdded(house, 'apexcharts-canvas');
    await openWeatherSheet(house);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-weather-forecast')).toHaveCount(0);
    await house.root().locator('#hdash-weather > [data-key="weather:hero"] button.tap').click();
    release();
    await expect(house.root().locator('hp-weather-forecast hp-chart .apexcharts-canvas')).toHaveCount(3);
    // let a second draw, if there were one, happen before counting
    await house.page.evaluate(
      () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    expect(
      await drawn(),
      'charts drawn: the seven-day, wind and pressure charts, once each, and none by the visit that was left',
    ).toBe(3);
  });
  test('a tap on a range tab while the chunk is still loading breaks nothing, and the chart is drawn when it lands', async ({
    house,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => (release = resolve));
    await house.page.route(CHUNK_URL, async r => {
      await gate;
      await r.continue();
    });
    await house.tab('energy');
    // the page's chart card draws no library chart; its sheet does, and its tabs are tapped while the chunk is still on its way
    await house.root().locator('hp-energy-item[data-key="energy:today"] hp-chart-card button.tap').click();
    // the fixture fails the test on the page error a chart drawn without the library would throw
    await house.root().locator('hp-energy-pane hp-sheet[open] hp-range-tabs').getByRole('tab', {name: 'Week'}).click();
    release();
    await expect(house.root().locator('#pane-energy .apexcharts-canvas').first()).toBeVisible();
  });

  test('Mermaid is fetched when the Automations tab opens, not on Home', async ({house}) => {
    // four minutes pass on Home (the idle screen comes at five): a timer that fetched Mermaid later would fire
    await house.clock.runFor(4 * 60_000);
    expect(libraries(house), 'chunks asked for on the Home tab').toEqual([]);

    await house.tab('auto');
    await expect(house.root().locator('#pane-auto .augraph svg').first()).toBeVisible({timeout: 10_000});
    await expect.poll(() => house.chunksWith(MERMAID), 'chunks holding Mermaid on the Automations tab').toHaveLength(1);
    // the flows are laid out by dagre (ADR 0034): ELK's chunk, 1.5 MB, is shipped but never asked for
    expect(
      house.chunkRequests.filter(u => /\/elk-[^/]*\.js/.test(u)),
      'ELK chunks asked for on the Automations tab',
    ).toEqual([]);
    // KaTeX (Mermaid's formulas, 259 kB) stays a lazy chunk of its own, asked for only by a label with $$…$$: none here
    expect(
      house.chunkRequests.filter(u => KATEX_CHUNK_URL.test(u)),
      'KaTeX chunks asked for on the Automations tab',
    ).toEqual([]);
  });

  test("when Mermaid's chunks cannot be fetched each flow says so, and nothing else breaks", async ({house}) => {
    await house.page.route(CHUNK_URL, r => r.abort());
    await house.tab('auto');
    const graphs = house.root().locator('#pane-auto .augraph');
    await expect(graphs.first()).toContainText("The flow drawing library didn't load");
    await expect(graphs.locator('svg')).toHaveCount(0);
    await house.tab('home');
  });
});

// The Ask sheet's code is a chunk of its own: a house that never taps the button never fetches it. It is told by what is inside it, as the libraries are.
const ASK_SHEET_CHUNK = /customElements\.define\(["'`]hp-ask-sheet["'`]/;

test.describe('the Ask feature chunk', () => {
  test.use({houseOpts: {cfg: ASK_CFG, time: AFTERNOON}});

  test('is not requested until the button is tapped, and then once, without the charts library', async ({house}) => {
    await withAsk(house);
    // four minutes pass on Home with the button drawn: a timer or a subscription that fetched the feature would fire
    await house.clock.runFor(4 * 60_000);
    expect(libraries(house), 'chunks asked for on the Home tab, with the Ask button drawn').toEqual([]);
    // a tab with no chart: opening one does not fetch the feature either
    await house.tab('lights');
    await house.tab('home');
    expect(house.chunksWith(ASK_SHEET_CHUNK)).toEqual([]);

    await askButton(house).click();
    await expect(askField(house)).toBeVisible();
    await expect.poll(() => house.chunksWith(ASK_SHEET_CHUNK), 'chunks holding the Ask sheet').toHaveLength(1);
    // an empty sheet draws no chart: the library is still not fetched
    expect(house.chunksWith(APEX)).toEqual([]);

    // the sheet closed and opened again does not fetch the feature a second time
    const requested = house.chunkRequests.length;
    await house.page.keyboard.press('Escape');
    await openAsk(house);
    expect(house.chunkRequests).toHaveLength(requested);
  });

  test('when the chunk cannot be fetched the sheet closes and the panel says so', async ({house}) => {
    await withAsk(house);
    await house.page.route(CHUNK_URL, r => r.abort());
    await askButton(house).click();
    await expect(house.root().locator('#toast')).toContainText("The Ask sheet didn't load");
    await expect(askField(house)).toHaveCount(0);
    expect(house.chunksWith(ASK_SHEET_CHUNK)).toEqual([]);
  });
});

// What's new's code and the changelog's data are a chunk of their own (spec 42, Install 16): a person with nothing new, or on a first visit, never fetches it; one who is behind fetches it once, when the sheet is about to show.
// the changelog's data, told by a release's key: only What's new's chunk has it
const RELEASE_DATA = /lines:\s*\[/;
const WHATS_NEW_SHEET_CHUNK = /customElements\.define\(["'`]hp-whats-new["'`]/;

test.describe('the What’s new chunk, with nothing new', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: seen(CURRENT)}});

  test('is not in the first load, and not fetched on Home or by a first visit’s record', async ({house}) => {
    await house.clock.runFor(4 * 60_000);
    expect(
      house.chunkRequests.filter(u => WHATS_NEW_CHUNK.test(u)),
      'What’s new chunks asked for',
    ).toEqual([]);
    expect(house.chunksWith(WHATS_NEW_SHEET_CHUNK)).toEqual([]);
    expect(house.chunksWith(RELEASE_DATA), 'the changelog’s data').toEqual([]);
  });
});

test.describe('the What’s new chunk, a release behind', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, userdata: seen(BEHIND)}});

  test('is fetched once, when the sheet is about to show, and holds the changelog’s data', async ({house}) => {
    await expect(whatsNewDialog(house)).toBeVisible();
    expect(house.chunkRequests.filter(u => WHATS_NEW_CHUNK.test(u))).toHaveLength(1);
    await expect.poll(() => house.chunksWith(WHATS_NEW_SHEET_CHUNK), 'chunks holding the sheet').toHaveLength(1);
    expect(house.chunksWith(RELEASE_DATA), 'chunks holding the changelog’s data').toEqual(
      house.chunksWith(WHATS_NEW_SHEET_CHUNK),
    );
    // the charts library is not part of it
    expect(house.chunksWith(APEX)).toEqual([]);
    // closed and opened again from Settings: no second request
    const requested = house.chunkRequests.length;
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(whatsNewDialog(house)).toBeHidden();
    await openSettings(house);
    await popup(house).locator('[data-whats-new]').dispatchEvent('click');
    await expect(whatsNewDialog(house)).toBeVisible();
    expect(house.chunkRequests).toHaveLength(requested);
  });

  test('when the chunk cannot be fetched the sheet does not show, and nothing else breaks', async ({house}) => {
    // a load of the page with the chunk refused: the person's version stays as it was
    await house.page.route(WHATS_NEW_CHUNK, r => r.abort());
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
    await house.clock.runFor(2_000);
    await expect(whatsNewDialog(house)).toHaveCount(0);
    await house.tab('climate');
    await house.tab('home');
  });
});
