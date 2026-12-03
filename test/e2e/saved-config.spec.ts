// The saved config (spec 42, "Where the options are saved, and the source rule"; ADR 0054): the panel takes its options from the frontend system data key
// `home_panel_config` when it holds a version the panel knows, and from the YAML block otherwise; the first draw waits for the key, a second and a half at most, so a
// house with saved options never draws its YAML ones first. The house is seeded through `sysdata` and its YAML block through `cfg`, never through the element.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {tileNames} from './lights';

// the two configs differ in what the Living room is called, which the Lights tab draws and Home's rooms read
const named = (name: string) => ({...FULL_CFG, names: {'Living room': {en: name}}});
const YAML_CFG = named('Yaml Parlour');
const SAVED = {version: 1, config: named('Saved Parlour')};

/** samples every frame from before the panel exists: whether its frame was on screen, and whether it was on screen while it held the YAML name */
const watchFrames = (house: House) =>
  house.page.addInitScript(() => {
    const seen = {frames: 0, hiddenFrames: 0, yamlOnScreen: 0, savedOnScreen: 0};
    (window as unknown as {seen: typeof seen}).seen = seen;
    const sample = () => {
      const app = document.querySelector('home-panel')?.shadowRoot?.querySelector<HTMLElement>('#app');
      if (app) {
        seen.frames++;
        if (getComputedStyle(app).visibility === 'hidden') seen.hiddenFrames++;
        else {
          // the text of the frame and of every shadow root under it (the panes draw in their own)
          const deep = (root: ParentNode): string =>
            [...root.querySelectorAll('*')].map(e => (e.shadowRoot ? deep(e.shadowRoot) : '')).join(' ') +
            (root.textContent ?? '');
          const text = deep(app);
          if (text.includes('Yaml Parlour')) seen.yamlOnScreen++;
          if (text.includes('Saved Parlour')) seen.savedOnScreen++;
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
const frames = (house: House) =>
  house.page.evaluate(
    () =>
      (window as unknown as {seen: {frames: number; hiddenFrames: number; yamlOnScreen: number; savedOnScreen: number}})
        .seen,
  );

test.describe('a house with saved options beside a different YAML block', () => {
  test.use({houseOpts: {cfg: YAML_CFG, sysdata: {home_panel_config: SAVED}}});

  test('has the saved ones in force', async ({house}) => {
    const names = await tileNames(house);
    expect(names).toContain('Saved Parlour');
    expect(names).not.toContain('Yaml Parlour');
    expect(names).toContain('Kitchen');
  });
});

test.describe('a house whose key is slow to answer', () => {
  test.use({houseOpts: {cfg: YAML_CFG, sysdata: {home_panel_config: SAVED}, sysdataDelay: 800}});

  test('draws nothing of the YAML options while it waits, and the saved ones when they arrive', async ({house}) => {
    // the fixture has loaded the page already: the sampler is installed and the page loaded again, so it sees the first frame
    await watchFrames(house);
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
    expect(await tileNames(house)).toContain('Saved Parlour');
    const seen = await frames(house);
    // the frame existed and was held back for a while, and no frame ever showed the YAML name
    expect(seen.hiddenFrames).toBeGreaterThan(10);
    expect(seen.yamlOnScreen).toBe(0);
    expect(seen.savedOnScreen).toBeGreaterThan(0);
  });
});

test.describe('a house whose key is slower than a second and a half', () => {
  test.use({houseOpts: {cfg: YAML_CFG, sysdata: {home_panel_config: SAVED}, sysdataDelay: 2600}});

  test('draws its YAML options when the wait is over, and the saved ones when they arrive', async ({house}) => {
    await watchFrames(house);
    await house.page.reload();
    await expect.poll(() => frames(house).then(seen => seen.yamlOnScreen), {timeout: 10_000}).toBeGreaterThan(0);
    await expect.poll(() => tileNames(house), {timeout: 10_000}).toContain('Saved Parlour');
    expect(await tileNames(house)).not.toContain('Yaml Parlour');
    // the sampler does see the YAML name when it is on screen, so its silence in the test above means something
    expect((await frames(house)).savedOnScreen).toBeGreaterThan(0);
  });
});

test.describe('a house with only a YAML block', () => {
  test.use({houseOpts: {cfg: YAML_CFG}});

  test('has the YAML options in force, as it always has', async ({house}) => {
    expect(await tileNames(house)).toContain('Yaml Parlour');
  });
});

test.describe('a house whose saved options are of a version this panel does not know', () => {
  test.use({houseOpts: {cfg: YAML_CFG, sysdata: {home_panel_config: {version: 2, config: named('Saved Parlour')}}}});

  test('keeps the YAML options', async ({house}) => {
    expect(await tileNames(house)).toContain('Yaml Parlour');
  });
});

test.describe('a house with nothing in its YAML block and nothing saved', () => {
  test.use({houseOpts: {cfg: {}}});

  test('draws the panel with no options, and no error', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#pane-home')).toBeVisible();
    expect(house.errors).toEqual([]);
  });
});
