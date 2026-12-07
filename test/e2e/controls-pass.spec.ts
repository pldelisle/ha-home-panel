// The last pass over the controls of spec 43 (Controls 12, #779): a keyboard, a screen reader and Reduce Motion over every surface that carries them.
// Keyboard: Tab reaches every control of the surface, in the surface, and the focused one wears a ring. Screen reader: every `<hp-slider>` (and the light sheet's pills and the dial, which are
// sliders too) has an accessible name and a value text a person can follow. Reduce Motion (the config sets it for every test): no control moves by `transform` or one of its properties, whether
// by a running animation or by a transition with a duration. It checks no behaviour, only what a keyboard, a screen reader and a still eye are given; the behaviour is in each control's own spec.
import type {Locator} from '@playwright/test';
import {test, expect, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';
import {openOfficeSheet} from './lights';
import {openSettings, openSubmenu} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

/** a surface a person can open, with the element that holds it and what its sliders are called */
type Surface = {
  name: string;
  open: (house: House) => Promise<void>;
  /** the element whose subtree is the surface */
  scope: (house: House) => Locator;
  /** the accessible name and the value text of each `<hp-slider>` knob in it, in order */
  sliders?: Array<{name: string; text: RegExp}>;
};

const room = (house: House) => house.root().locator('#pane-room');
const details = (house: House, id: string) =>
  room(house).locator(`hp-device-tile[data-entity="${id}"] button.details`).click();

const SURFACES: Surface[] = [
  {
    name: 'the Media tab',
    open: async h => {
      await h.tab('media');
      await expect(h.root().getByRole('slider', {name: 'Living room volume'})).toBeVisible();
    },
    scope: h => h.root().locator('#hdash-media'), // the grid of cards: the bar's end holds the Settings popup, whose Transparency slider is not Media's
    sliders: [{name: 'Living room volume', text: /^\d+\s?%$/}],
  },
  {
    name: 'the fan sheet',
    open: async h => {
      await openRoom(h, 'bedroom');
      await details(h, 'fan.bedroom_ceiling_fan');
      await expect(h.root().locator('hp-fan-sheet hp-slider')).toBeVisible();
    },
    scope: h => h.root().locator('hp-fan-sheet'),
    sliders: [{name: 'Speed', text: /^\d+\s?%$/}],
  },
  {
    name: 'the cover sheet',
    open: async h => {
      await openRoom(h, 'bedroom');
      await details(h, 'cover.bedroom_blind');
      await expect(h.root().locator('hp-cover-sheet hp-slider')).toHaveCount(2);
    },
    scope: h => h.root().locator('hp-cover-sheet'),
    sliders: [
      {name: 'Position', text: /^\d+ ?%/},
      {name: 'Tilt', text: /^\d+ ?%/},
    ],
  },
  {
    name: 'the water heater sheet',
    open: async h => {
      await openRoom(h, 'garage');
      await room(h).locator('hp-device-tile[data-entity="water_heater.tank"] button.tap').click();
      await expect(h.root().locator('hp-water-heater-sheet hp-slider')).toBeVisible();
    },
    scope: h => h.root().locator('hp-water-heater-sheet'),
    sliders: [{name: 'Target', text: /^\d+\s?°$/}],
  },
  {
    name: 'the humidifier sheet',
    open: async h => {
      await openRoom(h, 'bedroom');
      await details(h, 'humidifier.bedroom_humidifier');
      await expect(h.root().locator('hp-humidifier-sheet hp-slider')).toBeVisible();
    },
    scope: h => h.root().locator('hp-humidifier-sheet'),
    sliders: [{name: 'Target', text: /^\d+\s?%$/}],
  },
  {
    name: 'the light sheet',
    open: async h => {
      await openOfficeSheet(h);
      await expect(h.root().locator('#lsheet [role="slider"]').first()).toBeVisible();
    },
    scope: h => h.root().locator('#sh-light'),
  },
  {
    name: 'the Car tab',
    open: async h => {
      await h.tab('car');
      await expect(h.root().locator('#pane-car hp-car-item[data-key="car:hero"]')).toBeVisible();
    },
    scope: h => h.root().locator('#pane-car'),
  },
  {
    name: 'the Air tab',
    open: async h => {
      await h.tab('air');
      await expect(h.root().locator('#pane-air hp-air-controls hp-seg').first()).toBeVisible();
    },
    scope: h => h.root().locator('#pane-air'),
  },
  {
    name: 'the Climate tab',
    open: async h => {
      await h.tab('climate');
      await expect(h.root().locator('#pane-climate hp-climate-controls').first()).toBeVisible();
    },
    scope: h => h.root().locator('#pane-climate'),
  },
];

const THERMOSTAT_SHEET: Surface = {
  name: 'the thermostat sheet',
  open: async h => {
    await openRoom(h, 'living_room');
    await room(h).locator('hp-climate-item[data-key="thermostat:living_room"] hp-device-tile button.tap').click();
    const sheet = h.root().locator('#pane-climate hp-climate-pane hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet.locator('hp-dial [role="slider"]')).toBeVisible();
  },
  scope: h => h.root().locator('#pane-climate hp-climate-pane hp-sheet'),
};
SURFACES.push(THERMOSTAT_SHEET, {
  name: 'the settings popup',
  open: async h => {
    await openSettings(h);
  },
  scope: h => h.root().locator('hp-settings-popup'),
});

/** the elements of a subtree, the shadow roots inside it included, that a keyboard can stop on */
const STOPS = `button, [role="slider"], [role="switch"], [role="radio"], [role="tab"], a[href], select, input, textarea, [tabindex]`;

/** more Tabs than any surface has stops: a walk that has not left the surface by then has gone round */
const MAX_TABS = 150;

/** what a keyboard can stop on in the surface now: drawn, not disabled, not out of the Tab order (a roving group has one stop) */
const stopsOf = (scope: Locator) =>
  scope.evaluate((root, stops) => {
    const out: string[] = [];
    // two stops can carry one name (the light sheet has two "Auto colour" switches), so each element has its own number
    const ID = Symbol.for('controls-pass-id');
    const describe = (el: Element) => {
      const w = window as unknown as {__stops?: number};
      const e = el as unknown as {[k: symbol]: number};
      e[ID] ??= w.__stops = (w.__stops ?? 0) + 1;
      return `${el.localName}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24) ?? ''}" #${e[ID]}`;
    };
    const walk = (node: ParentNode) => {
      for (const el of node.querySelectorAll('*')) {
        if (el.shadowRoot) walk(el.shadowRoot);
        if (!el.matches(stops)) continue;
        const he = el as HTMLElement;
        const r = he.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (he.matches('[disabled], [aria-disabled="true"], [tabindex="-1"], [inert], [inert] *')) continue;
        if (getComputedStyle(he).visibility === 'hidden') continue;
        if (he.closest('[inert]') || he.closest('[hidden]')) continue;
        out.push(describe(el));
      }
    };
    if (root.shadowRoot) walk(root.shadowRoot);
    walk(root);
    return out;
  }, STOPS);

/** waits until the surface has drawn: its stops are there and the same on two reads in a row (no fixed wait, so a slow runner only waits longer) */
const settled = async (scope: Locator) => {
  let last = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await stopsOf(scope));
        const same = now === last && now !== '[]';
        last = now;
        return same;
      },
      {message: 'the surface settles', intervals: [100, 250, 500]},
    )
    .toBe(true);
};

test.describe('keyboard', () => {
  test.beforeEach(() => tabletOnly());

  for (const surface of SURFACES)
    test(`${surface.name}: Tab reaches every control, each wears a focus ring`, async ({house}) => {
      await surface.open(house);
      const scope = surface.scope(house);
      await settled(scope);
      const expected = await stopsOf(scope);
      expect(expected.length, 'the surface has controls').toBeGreaterThan(0);

      // the first stop of the surface takes the focus (as the surface does when it opens), then Tab goes on until the focus leaves the surface or comes round again
      await scope.evaluate((root, stops) => {
        const find = (node: ParentNode): HTMLElement | null => {
          for (const el of node.querySelectorAll('*')) {
            if (el.shadowRoot) {
              const inner = find(el.shadowRoot);
              if (inner) return inner;
            }
            const he = el as HTMLElement;
            if (!he.matches(stops) || he.matches('[disabled], [tabindex="-1"]')) continue;
            const r = he.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && getComputedStyle(he).visibility !== 'hidden') return he;
          }
          return null;
        };
        ((root.shadowRoot && find(root.shadowRoot)) || find(root))?.focus();
      }, STOPS);
      const stopNow = () =>
        scope.evaluate(root => {
          let a: Element | null = document.activeElement;
          while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
          if (!a) return null;
          // inside the surface? walk up through the shadow roots' hosts
          let n: Node | null = a;
          let inside = false;
          while (n) {
            if (n === root) {
              inside = true;
              break;
            }
            n = n.parentNode ?? (n as ShadowRoot).host ?? null;
          }
          const el = a as HTMLElement;
          const cs = getComputedStyle(el);
          const outlined = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
          const ID = Symbol.for('controls-pass-id');
          const w = window as unknown as {__stops?: number};
          const e = el as unknown as {[k: symbol]: number};
          e[ID] ??= w.__stops = (w.__stops ?? 0) + 1;
          const label = `${el.localName}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''} "${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24) ?? ''}" #${e[ID]}`;
          return {inside, label, outlined, focusedShadow: cs.boxShadow};
        });
      // back to the start: Shift+Tab until the focus is out of the surface, so the Tabs that follow meet the stops in the order a person does (and draw their ring: a script's focus draws none)
      for (let back = 0; back < MAX_TABS; back++) {
        const here = await stopNow();
        if (!here || !here.inside) break;
        await house.page.keyboard.press('Shift+Tab');
      }
      const reached: string[] = [];
      const ringless: string[] = [];
      for (let i = 0; i < MAX_TABS; i++) {
        await house.page.keyboard.press('Tab');
        const stop = await stopNow();
        if (!stop || !stop.inside) {
          if (reached.length) break;
          continue;
        }
        if (reached.includes(stop.label) && reached.at(-1) !== stop.label) break;
        if (reached.at(-1) !== stop.label) reached.push(stop.label);
        if (!stop.outlined && stop.focusedShadow === 'none') ringless.push(stop.label);
      }
      const missed = expected.filter(e => !reached.includes(e));
      expect(missed, `controls Tab did not reach (reached: ${reached.join('; ')})`).toEqual([]);
      expect(ringless, 'controls that take focus but draw nothing').toEqual([]);
    });
});

// Found by this pass and filed as #834: Tab went on from the last control of an open modal sheet into the page behind it. The sheet now holds the focus (ui/controllers/focus-containment.ts; every sheet in sheet-focus.spec.ts).
test('a modal sheet keeps Tab inside it (#834)', async ({house}) => {
  tabletOnly();
  const surface = SURFACES[1];
  await surface.open(house);
  for (let i = 0; i < 12; i++) {
    await house.page.keyboard.press('Tab');
    const inside = await surface.scope(house).evaluate(root => {
      let a: Element | null = document.activeElement;
      while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
      let n: Node | null = a;
      while (n) {
        if (n === root) return true;
        n = n.parentNode ?? (n as ShadowRoot).host ?? null;
      }
      return false;
    });
    expect(inside, `Tab ${i + 1} is still in the sheet`).toBe(true);
  }
});

test.describe('screen reader', () => {
  test.beforeEach(() => tabletOnly());

  for (const surface of SURFACES.filter(s => s.sliders))
    test(`${surface.name}: every <hp-slider> has a name and a value text`, async ({house}) => {
      await surface.open(house);
      const knobs = surface.scope(house).locator('hp-slider [role="slider"]');
      const count = surface.sliders!.length;
      await expect(knobs, 'sliders in the surface').toHaveCount(count);
      for (let i = 0; i < count; i++) {
        const knob = knobs.nth(i);
        const want = surface.sliders![i];
        await expect(knob).toHaveAccessibleName(want.name);
        await expect(knob).toHaveAttribute('aria-valuetext', want.text);
        await expect(knob).toHaveAttribute('aria-valuenow', /^-?\d+(\.\d+)?$/);
        await expect(knob).toHaveAttribute('aria-valuemin', /^-?\d/);
        await expect(knob).toHaveAttribute('aria-valuemax', /^-?\d/);
      }
    });

  // the settings popup's two sliders are in submenus
  for (const [menu, names] of [
    ['text', [{name: 'Text size', text: /./}]],
    ['glass', [{name: 'Transparency', text: /^\d+ ?%$/}]],
  ] as const)
    test(`the settings popup's ${menu} submenu: its <hp-slider> has a name and a value text`, async ({house}) => {
      await openSubmenu(house, menu);
      const knobs = house.root().locator('hp-settings-popup hp-slider [role="slider"]');
      await expect(knobs).toHaveCount(names.length);
      for (let i = 0; i < names.length; i++) {
        await expect(knobs.nth(i)).toHaveAccessibleName(names[i].name);
        await expect(knobs.nth(i)).toHaveAttribute('aria-valuetext', names[i].text);
      }
    });

  test('the light sheet colour row: the hue and the saturation sliders are named and say their value', async ({
    house,
  }) => {
    await house.setState('switch.adaptive_lighting_office_adapt_color', {state: 'off'});
    await house.setState('light.office_1', {
      attributes: {color_mode: 'hs', hs_color: [240, 100], rgb_color: [0, 0, 255]},
    });
    await openOfficeSheet(house);
    const knobs = house.root().locator('#lsheet hp-colour-row hp-slider [role="slider"]');
    await expect(knobs).toHaveCount(2);
    await expect(knobs.nth(0)).toHaveAccessibleName(/hue/i);
    await expect(knobs.nth(1)).toHaveAccessibleName(/saturation/i);
    for (const i of [0, 1]) await expect(knobs.nth(i)).toHaveAttribute('aria-valuetext', /./);
  });

  test('the light sheet’s two pills are sliders with a name and a value text', async ({house}) => {
    await openOfficeSheet(house);
    const pills = house.root().locator('#lsheet .lpill [role="slider"], #lsheet [role="slider"][data-lp]');
    await expect
      .poll(() => pills.count(), {message: 'the brightness and the colour temperature pills'})
      .toBeGreaterThanOrEqual(2);
    const count = await pills.count();
    for (let i = 0; i < count; i++) {
      await expect(pills.nth(i)).not.toHaveAccessibleName('');
      await expect(pills.nth(i)).toHaveAttribute('aria-valuetext', /./);
    }
  });

  // the Climate tab is a dashboard (Dashboards 4): a room's tile opens the full-screen sheet, whose dial is the setpoint
  test('the Climate tab’s setpoint dial is named for what it sets and says the temperature', async ({house}) => {
    await house.tab('climate');
    await house
      .root()
      .locator('#pane-climate hp-climate-item[data-key="thermostat:bedroom"] hp-device-tile button.tap')
      .click({position: {x: 16, y: 16}});
    const knob = house.root().locator('#pane-climate hp-climate-pane hp-sheet hp-dial [role="slider"]');
    await expect(knob).toHaveCount(1);
    await expect(knob).toHaveAccessibleName('Setpoint');
    await expect(knob).toHaveAttribute('aria-valuetext', /^\d+(\.\d+)? degrees$/);
  });

  test('the thermostat sheet’s dial is a slider with a name and a value text', async ({house}) => {
    await THERMOSTAT_SHEET.open(house);
    const dial = THERMOSTAT_SHEET.scope(house).locator('hp-dial [role="slider"]');
    await expect(dial).toHaveCount(1);
    await expect(dial).toHaveAccessibleName(/./);
    await expect(dial).toHaveAttribute('aria-valuetext', /^\d+(\.\d+)? degrees$/);
  });
});

/** what moves by `transform` in a surface: a running animation that names a transform property, and a transition with a duration on one (`all` included) */
const motionFindings = (scope: Locator) =>
  scope.evaluate(root => {
    const TRANSFORM = /^(transform|translate|scale|rotate)$/;
    const found: string[] = [];
    const name = (el: Element) =>
      `${el.localName}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
    const seconds = (v: string) =>
      v.split(',').map(s => (s.trim().endsWith('ms') ? parseFloat(s) / 1000 : parseFloat(s)));
    const walk = (node: ParentNode) => {
      for (const el of node.querySelectorAll('*')) {
        if (el.shadowRoot) walk(el.shadowRoot);
        // a chart is the charting library's own drawing, not a control
        if (
          el.closest('hp-chart, .apexcharts-canvas') ||
          (el.getRootNode() instanceof ShadowRoot && (el.getRootNode() as ShadowRoot).host.localName === 'hp-chart')
        )
          continue;
        for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(el, pseudo);
          const props = cs.transitionProperty.split(',').map(s => s.trim());
          const durations = seconds(cs.transitionDuration);
          const delays = seconds(cs.transitionDelay);
          props.forEach((p, i) => {
            const d = durations[i % durations.length] + delays[i % delays.length];
            if ((TRANSFORM.test(p) || p === 'all') && d > 0)
              found.push(`${name(el)}${pseudo ?? ''}: transition ${p} ${d}s`);
          });
        }
        for (const a of el.getAnimations({subtree: false})) {
          const frames = (a.effect as KeyframeEffect | null)?.getKeyframes?.() ?? [];
          const touched = new Set(frames.flatMap(f => Object.keys(f)));
          if ([...touched].some(k => TRANSFORM.test(k)) && a.playState === 'running')
            found.push(`${name(el)}: animation of ${[...touched].filter(k => TRANSFORM.test(k)).join(', ')}`);
        }
      }
    };
    if (root.shadowRoot) walk(root.shadowRoot);
    walk(root);
    return [...new Set(found)];
  });

test.describe('Reduce Motion', () => {
  test.beforeEach(() => tabletOnly());

  for (const surface of SURFACES)
    test(`${surface.name}: nothing moves by transform`, async ({house}) => {
      const reduces = await house.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
      expect(reduces, 'the run asks for Reduce Motion').toBe(true);
      await surface.open(house);
      const scope = surface.scope(house);
      await settled(scope);
      // touch the controls the way a hand does, so a press, a hover and a flip are in the state they animate from
      const switches = scope.getByRole('switch');
      if (await switches.count()) await switches.first().focus();
      const slider = scope.getByRole('slider').first();
      if (await slider.count()) {
        await slider.focus();
        await house.page.keyboard.press('ArrowRight');
      }
      const button = scope.getByRole('button').first();
      if (await button.count()) {
        const box = await button.boundingBox();
        if (box) {
          await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await house.page.mouse.down();
        }
      }
      expect(await motionFindings(scope)).toEqual([]);
      await house.page.mouse.up();
    });
});
