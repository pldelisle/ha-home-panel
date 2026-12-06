// Home Assistant text reaches the Mermaid source of a flow (step aliases, entity names, trace errors). It is drawn as
// text: none of it may act as Mermaid syntax, such as a %%{init}%% directive, a label closed early or a click handler.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, isPhone, phoneOnly, tabletOnly, KATEX_CHUNK_URL, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, WHY_AUTOMATIONS} from './houses';
import {automations as houseAutomations} from '../houses/full.mjs';

// what an automation's author could type as the alias of a step, each under the 64 characters a label keeps
const HOSTILE = {
  trigger: 'Door %%{init: {"theme":"dark"}}%%',
  condition: '"]; click A call alert(1)',
  first: "%%{init:{'themeCSS':'*{background:url(//x.invalid/a)}'}}%%",
  last: '100% sure %%{ never closed',
  // KaTeX's delimiters: Mermaid typesets a $$…$$ in a label, so this one must stay text (and KaTeX's chunk unfetched)
  math: 'Fan $$x$$',
};
// Mermaid reads `#nn;` and `#name;` as entities, in a label too, and decodes them before it looks for a directive or for
// `$$`: each of these must stay the characters typed. Then plain text with a # in it, which has to read as typed
const ENTITIES = [
  '#36;#36;y#36;#36;', // two $ typed as entities, to make `$$y$$` for KaTeX after the decoding
  '#37;#37;{init}', // two % as entities, to make a directive
  '#lt;img onerror#gt;', // a tag as entities
  '#quot;]; click', // a quote closing the label, as an entity
  'Room #2', // not an entity at all
];

// the test house's automations, with those aliases on the steps of the one the Automations tab draws first. Every one of
// its nodes has a subtitle (the time of the run), and a subtitle carries a `;` (`font-weight:500;opacity:.75`) that
// Mermaid's `style` pre-pass takes in place of a label's own: this flow passed by luck for a `%` or `#` at the end of a
// label. The flow below, with no run stored, has no subtitles and is the one that tells (#97)
type Automation = {config: {id: string; triggers: object[]; conditions: object[]; actions: object[]}};
const automations = (houseAutomations as Automation[]).map(a => {
  if (a.config.id !== 'front_door_light') return a;
  const c = structuredClone(a.config),
    alias = (o: object, text: string) => ({...o, alias: text});
  c.triggers[0] = alias(c.triggers[0], HOSTILE.trigger);
  c.conditions[0] = alias(c.conditions[0], HOSTILE.condition);
  c.actions[0] = alias(c.actions[0], HOSTILE.first);
  c.actions[1] = alias(c.actions[1], HOSTILE.math);
  c.actions[2] = alias(c.actions[2], HOSTILE.last);
  // five more steps, one for each text above
  for (const text of ENTITIES)
    c.actions.push(alias({action: 'light.turn_off', target: {entity_id: 'light.living_room_1'}}, text));
  return {...a, config: c};
});

test.describe('Home Assistant text in a flow', () => {
  test.use({houseOpts: {cfg: FULL_CFG, automations}});

  test('is drawn as it was typed and changes nothing else', async ({house}) => {
    tabletOnly(); // the phone has no Automations tab
    const outside: string[] = [];
    await house.page.route(/x\.invalid/, r => (outside.push(r.request().url()), r.abort()));
    // nothing the flow draws reaches beyond the house: no request to another host
    house.page.on('request', r => {
      if (!/^(data|blob|about):/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') outside.push(r.url());
    });
    await house.tab('auto');
    const flow = house.root().locator('#pane-auto .auc', {hasText: 'Entrance'}),
      svg = flow.locator('.augraph svg');
    await expect(svg).toBeVisible({timeout: 10_000});
    for (const text of [...Object.values(HOSTILE), ...ENTITIES]) await expect(svg).toContainText(text);
    // no formula was typeset (KaTeX writes a <math> element) and KaTeX's chunk was never asked for
    await expect(svg.locator('math, .katex')).toHaveCount(0);
    expect(
      house.chunkRequests.filter(u => KATEX_CHUNK_URL.test(u)),
      'KaTeX chunks fetched',
    ).toEqual([]);
    // nor a tag or a click handler from an entity
    await expect(svg.locator('img, script, [onerror]')).toHaveCount(0);
    // no directive reached Mermaid: the text and the nodes have the panel's colours, not the dark theme's, and the
    // stylesheet has no rule from the alias
    const [card, ring, fg] = await house
      .root()
      .locator('#app')
      .evaluate(el => ['--card', '--ring', '--fg'].map(n => getComputedStyle(el).getPropertyValue(n).trim()));
    const style = (await svg.locator('style').first().textContent()) ?? '';
    expect(style).toMatch(new RegExp(`^#hpau\\d+\\{[^}]*fill:${fg};`));
    expect(style).toContain(`.node path{fill:${card};stroke:${ring};`);
    expect(style).not.toContain('x.invalid');
    expect(outside, 'requests the flow made outside the house').toEqual([]);
  });
});

// What each text below is drawn as. Mermaid's entity pre-pass (`text.replace(/style.*:\S*#.*;/g, …)`) drops the last `;` of
// a source line that has a `#` after `style…:` with no space between, so `toMermaid` ends every node and edge line in a `;`
// of its own. These are all the shapes and line kinds the panel writes, without a subtitle: a `%` or `#` that ends a label
const PERCENT = {
  trigger: '10%', // a stadium, and (with the second trigger) the ANY circle
  trigger2: '%',
  check: 'Room #2;', // a node, and an `if` (a diamond), below: ends in what reads as an entity, so it is escaped
  entity: '#36;#36;y#36;#36;', // typed entities, as in the flow above
  step: 'Fan at 20%',
  script: '50%', // the name of a script: a `[[…]]` node
  ifCheck: 'Sun at 30%',
  caseA: '40% off', // choice labels: the text on an edge
  caseB: '60%',
  caseC: '#9;',
  then: '70%',
  lamp: 'Lamp 80%',
  last: '#8;',
};
const pctFlow = {
  entity_id: 'automation.percent_flow',
  noRun: true,
  config: {
    id: 'percent_flow',
    alias: 'Percent flow',
    mode: 'single',
    triggers: [
      {trigger: 'time', at: '07:00:00', alias: PERCENT.trigger},
      {trigger: 'time', at: '08:00:00', alias: PERCENT.trigger2},
      {trigger: 'time', at: '09:00:00', alias: HOSTILE.trigger},
    ],
    conditions: [
      {condition: 'state', entity_id: 'sun.sun', state: 'below_horizon', alias: PERCENT.check},
      {condition: 'state', entity_id: 'sun.sun', state: 'below_horizon', alias: HOSTILE.condition},
    ],
    actions: [
      // the other aliases of the flow above, so they are drawn with no subtitle too
      ...[HOSTILE.first, HOSTILE.math, HOSTILE.last, ...ENTITIES].map(alias => ({
        action: 'light.turn_off',
        target: {entity_id: 'light.living_room_1'},
        alias,
      })),
      {action: 'light.turn_on', target: {entity_id: 'light.living_room_1'}, alias: PERCENT.entity},
      {action: 'light.turn_off', target: {entity_id: 'light.living_room_1'}, alias: PERCENT.step},
      {action: 'script.percent_script'},
      {
        if: [{condition: 'state', entity_id: 'sun.sun', state: 'above_horizon', alias: PERCENT.ifCheck}],
        then: [{action: 'light.turn_on', target: {entity_id: 'light.living_room_1'}, alias: PERCENT.then}],
      },
      {
        choose: [
          {
            alias: PERCENT.caseA,
            conditions: [{condition: 'state', entity_id: 'sun.sun', state: 'below_horizon'}],
            sequence: [{action: 'light.turn_on', target: {entity_id: 'light.living_room_1'}, alias: 'Lamp #7'}],
          },
          {
            alias: PERCENT.caseB,
            conditions: [{condition: 'state', entity_id: 'sun.sun', state: 'above_horizon'}],
            sequence: [{action: 'light.turn_off', target: {entity_id: 'light.living_room_1'}, alias: PERCENT.lamp}],
          },
          {
            alias: PERCENT.caseC,
            conditions: [{condition: 'state', entity_id: 'sun.sun', state: 'above_horizon'}],
            sequence: [{action: 'light.turn_off', target: {entity_id: 'light.living_room_1'}, alias: PERCENT.last}],
          },
        ],
      },
    ],
  },
};

test.describe('A % or # that ends a label in a flow with no run stored', () => {
  test.use({houseOpts: {cfg: FULL_CFG, automations: [...automations, pctFlow]}});

  test('is drawn as typed, in every shape, edge and line kind', async ({house}) => {
    tabletOnly();
    await house.setState('script.percent_script', {state: 'off', attributes: {friendly_name: PERCENT.script}});
    await house.tab('auto');
    await house.root().locator('#pane-auto .aurow[data-au="percent_flow"]').click();
    const flow = house.root().locator('#pane-auto .auc.ausel'),
      svg = flow.locator('.augraph svg');
    await expect(flow.locator('.status', {hasText: 'no run stored'})).toBeVisible();
    await expect(svg).toBeVisible({timeout: 10_000});
    // a label at the end of its source line: `"100%"` is `100#37;` and a `#2;` is `#35;2;`, as it reads as an entity (the
    // `Room #2` of ENTITIES does not, and stays as it is)
    // a lone % is in every other label's text, so it is asked for as a whole label
    await expect.soft(svg.locator('.node', {hasText: /^Trigger%$/})).toHaveCount(1, {timeout: 1000});
    for (const text of [...Object.values(PERCENT), ...Object.values(HOSTILE), ...ENTITIES])
      await expect.soft(svg, text).toContainText(text, {timeout: 1000});
  });
});

// the tab: the rail's on a tablet, More's list on a phone (Automations is not one of the bar's four)
const openAuto = async (house: House) => {
  if (!isPhone(house)) return house.tab('auto');
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="auto"] button').click();
  await expect(house.root().locator('#pane-auto')).toBeVisible();
};

// The page drawn by the feature (#273, spec 44 Dashboards 12): the bar's line and chips and the Today dots from the test house's runs, a row's card with its flow, the
// twenty-second rule of the runs' list, nothing redrawn for an entity the page does not read, and no accessibility finding
test.describe('the Automations page', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
  test.beforeEach(tabletOnly);

  const pane = (house: House) => house.root().locator('#pane-auto');

  test('says what ran today in its bar and draws a dot per run', async ({house}) => {
    await house.tab('auto');
    const bar = pane(house).locator('hp-header-bar');
    await expect(bar.getByRole('heading', {level: 1, name: 'Automations'})).toBeVisible();
    await expect(bar.locator('.sub')).toHaveText('nothing running · 3 enabled');
    await expect(bar.locator('.chiprow > .chip')).toHaveText(['3 runs today', /^Next \d/]);
    await expect(pane(house).locator('.aud:not(.up)')).toHaveCount(3);
    // the 5 pm run still to come is a dot of its own with the 6 pm one, or in a group with a run: either way one says it is scheduled
    await expect(pane(house).locator('.aud[aria-label*="scheduled"]')).not.toHaveCount(0);
  });

  test('a row of the list selects its automation, and its card comes first with its flow', async ({house}) => {
    await house.tab('auto');
    const row = pane(house).locator('.aurow[data-au="front_door_light"]');
    await expect(row).toHaveAttribute('aria-pressed', 'false');
    await row.click();
    await expect(row).toHaveAttribute('aria-pressed', 'true');
    const card = pane(house).locator('.auc.ausel');
    await expect(card.locator('h3')).toHaveText(/^Selected · Entrance/);
    await expect(card.locator('.augraph svg')).toBeVisible({timeout: 10_000});
    await card.locator('.close').click();
    await expect(pane(house).locator('.auc.ausel')).toHaveCount(0);
  });

  // HIG, Buttons: 44x44 pt. A dot is a 44 pt button round a smaller drawn dot, a row of the list is as tall; no sentence tells
  // to tap, and the list is rows with a name, when it last ran and a chevron, the selected one filled
  test('the dots and the rows are 44 pt targets, and the list has no tap hint', async ({house}) => {
    await house.tab('auto');
    const size = (l: Locator) =>
      l.evaluateAll(els => els.map(e => e.getBoundingClientRect()).map(r => [r.width, r.height]));
    const dots = await size(pane(house).locator('.aud'));
    expect(dots.length).toBeGreaterThan(0);
    for (const [w, h] of dots) expect([w, h]).toEqual([44, 44]);
    // the drawn dot stays 28 pt (20 when the run was skipped), or the same with a count
    for (const w of (await size(pane(house).locator('.aud:not(.skip) .d'))).map(([w]) => w)) expect(w).toBe(28);
    const rows = await size(pane(house).locator('.aurow'));
    expect(rows).toHaveLength(3);
    for (const [, h] of rows) expect(h).toBeGreaterThanOrEqual(44);
    const row = pane(house).locator('.aurow[data-au="front_door_light"]');
    await expect(row).toContainText('Entrance');
    await expect(row.locator('small')).not.toBeEmpty();
    await expect(row.locator('svg')).toHaveCount(1);
    const fill = (l: Locator) => l.evaluate(e => getComputedStyle(e).backgroundColor);
    const unselected = await fill(row);
    await row.click();
    const selected = await fill(row);
    expect(selected).not.toBe(unselected);
    // the neutral selection fill, the sidebar's, and not only a colour: the chevron stays and the selected state is said
    const navSel = await row.evaluate(e => {
      const probe = document.createElement('i');
      probe.style.background = 'var(--nav-sel-bg)';
      e.append(probe);
      const c = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return c;
    });
    expect(selected).toBe(navSel);
    await expect(pane(house)).not.toContainText(/\btap\b/i);
  });

  test('asks for the list of runs once when the tab opens, not again within twenty seconds', async ({house}) => {
    await house.tab('auto');
    await expect(pane(house).locator('hp-run-timeline')).toBeAttached();
    // just under the twenty seconds the list is held for: a shorter hold would ask again within this window
    await house.clock.runFor(19_500);
    const lists = (await house.reads()).filter(r => r.startsWith('trace/list'));
    expect(lists).toHaveLength(1);
  });

  test('a light change gives zero mutations in the pane', async ({house}) => {
    await house.tab('auto');
    await expect(pane(house).locator('.augraph svg').first()).toBeVisible({timeout: 10_000});
    await house.mutations.reset();
    await house.setState('light.living_room_1', {state: 'on'});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(
      await house.mutations.count(
        'hp-dashboard-pane, hp-automations-card, hp-run-timeline, hp-flow-card, hp-automation-list',
      ),
    ).toBe(0);
  });

  test('the tab has no serious or critical accessibility finding', async ({house}) => {
    await house.tab('auto');
    await expect(pane(house).locator('.augraph svg').first()).toBeVisible({timeout: 10_000});
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    const bad = violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .flatMap(v => v.nodes.map(() => v.id));
    expect(bad).toEqual([]);
  });
});

// HIG audit 15 (#428). Both shapes: the dots' legend of four marks replaces the paragraph that explained them.
test.describe('the Automations page, the dots legend', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('names the four marks of a dot, in a legend and not in a paragraph', async ({house}) => {
    await openAuto(house);
    const today = house.root().locator('#pane-auto hp-run-timeline');
    await expect(today.locator('.audots span')).toHaveText([
      'ran',
      'checked, did nothing',
      'running now',
      'still to come',
    ]);
    await expect(today.locator('.auhead p')).not.toContainText('Filled');
  });
});

// On a phone Today's card is followed by the list; a row opens that automation's flow and last run in a sheet, and the flow is
// drawn (Mermaid fetched) only then.
test.describe('the Automations page on a phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
  test.beforeEach(phoneOnly);

  test('has the list under Today and no flow until a row opens its sheet', async ({house}) => {
    await openAuto(house);
    const pane = house.root().locator('#pane-auto');
    await expect(pane.locator('hp-automations-card[kind="today"] hp-run-timeline')).toBeAttached();
    await expect(pane.locator('hp-automations-card[kind="list"] hp-automation-list')).toBeAttached();
    // a phone has no Last completed card: the flow is a sheet's
    await expect(pane.locator('hp-automations-card[kind="flow"]')).toHaveCount(0);
    await expect(pane.locator('.augraph')).toHaveCount(0);
    // Home's tiles ask for their object set; no library is asked for before a flow is opened
    expect(
      house.chunkRequests.filter(u => !/\/chunks\/objects-/.test(u)),
      'chunks asked for before a flow is opened',
    ).toEqual([]);
    await pane.locator('.aurow[data-au="front_door_light"]').click();
    const sheet = pane.locator('hp-sheet .sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('h2')).toContainText('Entrance'); // the sheet says the name; the framed card draws no title
    await expect(pane.locator('hp-sheet hp-flow-card .auc.ausel')).toHaveCount(1);
    await expect(pane.locator('hp-sheet hp-flow-card .auc.ausel h3')).toHaveCount(0);
    await expect(pane.locator('hp-sheet hp-flow-card .augraph svg')).toBeVisible({timeout: 10_000});
    await house.page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(pane.locator('.augraph')).toHaveCount(0);
  });

  // the host may be asked for the sheet by something that selected nothing: no empty sheet stays over the tab
  test('closes the flow sheet when it is asked for with nothing selected', async ({house}) => {
    await openAuto(house);
    const pane = house.root().locator('#pane-auto');
    await pane
      .locator('hp-run-timeline')
      .evaluate(el =>
        el.dispatchEvent(
          new CustomEvent('sheet-request', {bubbles: true, composed: true, detail: {id: 'automations.flow'}}),
        ),
      );
    await expect(pane.locator('hp-sheet')).not.toHaveAttribute('open', /.*/);
    await expect(pane.locator('hp-sheet .sheet')).toBeHidden();
  });
});

// The page is a dashboard (spec 44, Dashboards 12): a bar over three cards, each a full row of the page grid, which an admin arranges and the flow still follows a pick through.
test.describe('the Automations page as a dashboard', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  const pane = (house: House) => house.root().locator('#pane-auto');
  const grid = (house: House) => pane(house).locator('#hdash-auto');
  const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');
  const items = (house: House) =>
    grid(house)
      .locator('> [data-key]:not([hidden])')
      .evaluateAll(els => els.map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})));
  const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
  const savedOrder = (house: House) =>
    (
      (saves(house).at(-1)?.value as {layouts?: {auto?: Record<string, {items: {key: string}[]}>}} | undefined)?.layouts
        ?.auto?.[cls()]?.items ?? []
    ).map(i => i.key);
  const controls = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"]`);
  const edit = async (house: House) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(pane(house).locator('hp-dashboard-pane')).toHaveAttribute('editing');
  };

  test('is the bar over Today, Last completed and Every automation, each a row of the grid, the bar the page’s one h1', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('auto');
    await expect(pane(house).locator('hp-run-timeline .autoday')).toBeVisible();
    await expect(pane(house).locator('hp-flow-card .auc').first()).toBeVisible();
    expect(await items(house)).toEqual([
      {key: 'auto:today', size: 'row'},
      {key: 'auto:flow', size: 'row'},
      {key: 'auto:list', size: 'row'},
    ]);
    // the cards are the existing elements inside a card item, in the order of the page
    await expect(grid(house).locator('> [data-key="auto:today"] hp-run-timeline')).toBeAttached();
    await expect(grid(house).locator('> [data-key="auto:flow"] hp-flow-card').first()).toBeAttached();
    await expect(grid(house).locator('> [data-key="auto:list"] hp-automation-list')).toBeAttached();
    // the bar is above the grid and is no item of it; one h1, the bar's, where the shell's own is not drawn
    const bar = (await pane(house).locator('hp-header-bar').boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual((await grid(house).boundingBox())!.y);
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(house.root().getByRole('heading', {level: 1})).toHaveText('Automations');
    await expect(house.root().locator('header.head')).toHaveCount(0);
  });

  test('a row of the list still selects its flow, which the Last completed card draws first, and its close takes it away', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('auto');
    await pane(house).locator('.aurow[data-au="front_door_light"]').click();
    const card = grid(house).locator('> [data-key="auto:flow"] .auc.ausel');
    await expect(card.locator('h3')).toHaveText(/^Selected · Entrance/);
    await expect(card.locator('.augraph svg')).toBeVisible({timeout: 10_000});
    // no sheet: the flow is on the page
    await expect(house.root().locator('hp-automations-sheet hp-sheet .sheet')).toBeHidden();
    await card.locator('.close').click();
    await expect(grid(house).locator('.auc.ausel')).toHaveCount(0);
  });

  test('an admin arranges the cards: the list moved first is saved under layouts.auto, and the flow still follows a pick', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('auto');
    await edit(house);
    await controls(house, 'auto:list').locator('.menu-btn').click();
    await controls(house, 'auto:list').getByRole('menuitem', {name: 'Move earlier'}).click();
    await expect.poll(() => savedOrder(house)).toEqual(['auto:today', 'auto:list', 'auto:flow']);
    await house.root().getByRole('toolbar', {name: 'Edit this page'}).getByRole('button', {name: 'Done'}).click();
    expect((await items(house)).map(i => i.key)).toEqual(['auto:today', 'auto:list', 'auto:flow']);
    await pane(house).locator('.aurow[data-au="front_door_light"]').click();
    await expect(grid(house).locator('.auc.ausel .augraph svg')).toBeVisible({timeout: 10_000});
  });

  test('the Last completed card moved later still draws a pick on the page, with no sheet', async ({house}) => {
    tabletOnly();
    await house.tab('auto');
    await edit(house);
    // the card itself is moved in the grid (it leaves the page and comes back): it is still the flow's place
    await controls(house, 'auto:flow').locator('.menu-btn').click();
    await controls(house, 'auto:flow').getByRole('menuitem', {name: 'Move later'}).click();
    await expect.poll(() => savedOrder(house)).toEqual(['auto:today', 'auto:list', 'auto:flow']);
    await house.root().getByRole('toolbar', {name: 'Edit this page'}).getByRole('button', {name: 'Done'}).click();
    await pane(house).locator('.aurow[data-au="front_door_light"]').click();
    await expect(grid(house).locator('.auc.ausel .augraph svg')).toBeVisible({timeout: 10_000});
    await expect(house.root().locator('hp-automations-sheet hp-sheet .sheet')).toBeHidden();
  });

  test('with the Last completed card taken off, a row opens the flow in the sheet instead', async ({house}) => {
    tabletOnly();
    await house.tab('auto');
    await edit(house);
    await controls(house, 'auto:flow').locator('.badge').click();
    await expect.poll(() => savedOrder(house)).not.toContain('auto:flow');
    await house.root().getByRole('toolbar', {name: 'Edit this page'}).getByRole('button', {name: 'Done'}).click();
    await expect(pane(house).locator('hp-flow-card')).toHaveCount(0);
    await pane(house).locator('.aurow[data-au="front_door_light"]').click();
    const sheet = pane(house).locator('hp-automations-sheet hp-sheet .sheet');
    await expect(sheet).toBeVisible();
    await expect(pane(house).locator('hp-automations-sheet hp-flow-card .augraph svg')).toBeVisible({timeout: 10_000});
    await house.page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('a phone’s page has no Last completed card: the flow is a sheet’s there', async ({house}) => {
    phoneOnly();
    await openAuto(house);
    expect((await items(house)).map(i => i.key)).toEqual(['auto:today', 'auto:list']);
  });
});

test.describe('the Automations page in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON}});

  test('says its bar in French', async ({house}) => {
    tabletOnly();
    await house.tab('auto');
    const bar = house.root().locator('#pane-auto hp-header-bar');
    await expect(bar.getByRole('heading', {level: 1})).toHaveText('Automatisations');
    await expect(bar.locator('.chiprow > .chip')).toHaveText([/^3 exécutions aujourd/, /^Prochaine à /]);
  });
});

// Why didn't it run? (spec 35, ADR 0061): the house's runs today end each their own way and two automations missed a clock
// time this morning. The Today card lists what did not run under its legend, latest first, each row a 44 pt button that
// selects its run as its dot does; the dots say the reason; the loader asks for the traces of those runs once, on the tab only.
test.describe('the Automations page, why it did not run', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, automations: WHY_AUTOMATIONS}});

  const today = (house: House) => house.root().locator('#pane-auto hp-run-timeline');
  const rows = (house: House) => today(house).locator('.aunot .aunr');

  test('lists the runs that did not run, latest first, each with its reason', async ({house}) => {
    await openAuto(house);
    await expect(today(house).getByRole('heading', {name: "Didn't run"})).toBeVisible();
    await expect(today(house).getByRole('list', {name: "Didn't run"})).toBeVisible();
    await expect(rows(house).locator('.t')).toHaveText(['11:00 am', '10:00 am', '9:00 am', '7:30 am', '6:00 am']);
    await expect(rows(house).locator('.nm')).toHaveText([
      'Water heater - boost when cold',
      'Entrance - light when the door opens after dark',
      'Heating - evening setpoints',
      'Kitchen - lights at breakfast',
      'Heating - morning setpoints',
    ]);
    await expect(rows(house).locator('.why')).toHaveText([
      /was 52\.4.*not below 45/,
      /^Failed at “/,
      /was on$/,
      /^Didn.t start: it wasn.t active until 8:30 am$/,
      /^Didn.t start: it was switched off$/,
    ]);
    // each row says its whole line, and is a 44 pt target
    await expect(rows(house).first()).toHaveAccessibleName(
      /^11:00\sam ?, Water heater - boost when cold ?, Water heater/,
    );
    const heights = await rows(house).evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
    await expect(today(house).locator('.aumore')).toHaveCount(0);
  });

  test('a dot says why its run did not run, and a missed run is a dashed mark of its own in the legend', async ({
    house,
  }) => {
    await openAuto(house);
    await expect(today(house).locator('.aud[aria-label*="did not start"]')).not.toHaveCount(0);
    await expect(today(house).locator('.aud[aria-label*="was on"]')).not.toHaveCount(0);
    await expect(today(house).locator('.audots span')).toHaveText([
      'ran',
      'checked, did nothing',
      'running now',
      'still to come',
      'did not start',
    ]);
    const border = await today(house)
      .locator('.audots i.miss')
      .evaluate(e => getComputedStyle(e).borderTopStyle);
    expect(border).toBe('dashed');
  });

  test('a row selects its run: its card comes first and says why it did not run', async ({house}) => {
    tabletOnly();
    await house.tab('auto');
    await rows(house).nth(2).click();
    const card = house.root().locator('#pane-auto .auc.ausel');
    await expect(card.locator('h3')).toHaveText(/^Selected · Heating - evening/);
    await expect(card.locator('.auhead p')).toContainText("didn't run because");
  });

  test('on a phone a row opens the run in the flow sheet', async ({house}) => {
    phoneOnly();
    await openAuto(house);
    await rows(house).nth(2).click();
    const sheet = house.root().locator('#pane-auto hp-sheet .sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('h2')).toContainText('Heating - evening');
    await expect(house.root().locator('#pane-auto hp-sheet .auc.ausel .auhead p')).toContainText("didn't run because");
    await house.page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('asks for the traces of the runs that did not run once the tab opens, and not again', async ({house}) => {
    tabletOnly();
    const gets = async () => (await house.reads()).filter(r => r.startsWith('trace/get'));
    expect(await gets()).toEqual([]);
    await house.tab('auto');
    await expect(rows(house)).toHaveCount(5);
    const first = await gets();
    // the three runs that stopped or failed each have their trace asked for, and no run twice
    expect(new Set(first).size).toBe(first.length);
    for (const id of ['heating_evening', 'front_door_light', 'water_heater_boost'])
      expect(first.some(r => r.includes(id))).toBe(true);
    await house.clock.runFor(25_000);
    expect(await gets()).toEqual(first);
  });

  test('the tab has no serious or critical accessibility finding', async ({house}) => {
    tabletOnly();
    await house.tab('auto');
    await expect(rows(house)).toHaveCount(5);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    const bad = violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .flatMap(v => v.nodes.map(() => v.id));
    expect(bad).toEqual([]);
  });
});

// the full house: no run today has a reason to give and nothing was missed
test.describe('the Automations page with nothing that did not run', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('draws no "Didn’t run" list and no missed mark in its legend', async ({house}) => {
    await openAuto(house);
    const today = house.root().locator('#pane-auto hp-run-timeline');
    await expect(today.locator('.audots span')).toHaveCount(4);
    await expect(today.locator('.aunot')).toHaveCount(0);
  });
});

test.describe('the Automations page, why it did not run, in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, automations: WHY_AUTOMATIONS}});

  test('says the list and its reasons in French', async ({house}) => {
    tabletOnly();
    await house.tab('auto');
    const today = house.root().locator('#pane-auto hp-run-timeline');
    await expect(today.getByRole('heading', {name: 'Non exécutées'})).toBeVisible();
    await expect(today.locator('.aunr .why').last()).toHaveText(/^N.a pas démarré/);
  });
});
