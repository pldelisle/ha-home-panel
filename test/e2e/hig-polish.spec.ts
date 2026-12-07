// Small HIG polish from the Dec 6 audit (#1025): what the audit measured over a whole tab, as scans of every tab shown. No visible text under 11 px (the iOS minimum:
// the Review's month labels and the clock's "am"), no focusable element without a name on the Review (the header's scrolling chip strip), and the error toast in dark
// at 4.5:1 or more (Nov 17 item 12). Each item's own behaviour is in its page's spec (review, brief, car, settings, header, home).
import {test, expect, eachShownTab, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openSettings} from './settings-controls';

const PRICED = {...FULL_CFG, review: {tariff: {price: 0.1, fixed_per_day: 0.5}}};
test.use({houseOpts: {cfg: PRICED, time: AFTERNOON, longRecorder: true}});

// the Review is under More on a phone
const openReview = async (house: House) => {
  if (isPhone(house)) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="review"] button').click();
    await expect(house.root().locator('#pane-review')).toBeVisible();
  } else await house.tab('review');
};

/** the visible text runs under 11 px in every shadow root of the open panel, as lines a report reads */
const smallText = (house: House) =>
  house.page.evaluate(() => {
    const found = new Set<string>();
    const walk = (root: Document | ShadowRoot) => {
      for (const e of root.querySelectorAll('*')) {
        if (e.shadowRoot) walk(e.shadowRoot);
        if (e.closest('svg') || ['style', 'script', 'option'].includes(e.localName)) continue;
        const own = [...e.childNodes].filter(c => c.nodeType === 3 && c.textContent!.trim());
        if (!own.length) continue;
        if (!(e as HTMLElement).checkVisibility({visibilityProperty: true, opacityProperty: true})) continue;
        const range = document.createRange();
        range.selectNodeContents(e);
        const r = range.getBoundingClientRect();
        // a clipped-away text (a visually hidden label) is no text on screen
        if (r.width < 2 || r.height < 2) continue;
        const size = parseFloat(getComputedStyle(e).fontSize);
        if (size < 10.95)
          found.add(
            `${size.toFixed(1)}px ${e.localName}.${[...e.classList].join('.')} "${own[0].textContent!.trim().slice(0, 24)}"`,
          );
      }
    };
    walk(document);
    return [...found];
  });

test.describe('no text under 11 px', () => {
  test('on every shown tab, the Review and the settings popup', async ({house}) => {
    test.slow();
    await eachShownTab(house, async tab => {
      expect.soft(await smallText(house), `visible text under 11 px on the ${tab} tab`).toEqual([]);
    });
    await openReview(house);
    // the month strip's labels and the clock's suffix
    await expect(house.root().locator('hp-review-item .strip .bar small').first()).toBeVisible();
    expect.soft(await smallText(house), 'visible text under 11 px on the Review').toEqual([]);
    await openSettings(house);
    expect.soft(await smallText(house), 'visible text under 11 px in the settings popup').toEqual([]);
  });
});

/** the tab stops of the open panel, in every shadow root, that no name reaches: a control's name is its label, `aria-labelledby`, `title` or (a button, a link) its content; a scroll region's is its label */
const unnamed = (house: House) =>
  house.page.evaluate(() => {
    const found: string[] = [];
    const NAMED_BY_CONTENT =
      'button, a[href], [role=button], [role=tab], [role=switch], [role=radio], [role=checkbox], [role=link]';
    const walk = (root: Document | ShadowRoot) => {
      for (const e of root.querySelectorAll<HTMLElement>('*')) {
        if (e.shadowRoot) walk(e.shadowRoot);
        const tab = e.getAttribute('tabindex');
        const focusable =
          (tab !== null && Number(tab) >= 0) ||
          e.matches(
            'button:not(:disabled), a[href], input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)',
          );
        if (!focusable) continue;
        if (!e.checkVisibility({visibilityProperty: true}) || e.closest('[inert]')) continue;
        const label = (e.getAttribute('aria-label') ?? '').trim();
        const by = e.getAttribute('aria-labelledby');
        const byText = by
          ? by
              .split(/\s+/)
              .map(id => (e.getRootNode() as Document | ShadowRoot).getElementById(id)?.textContent?.trim() ?? '')
              .join('')
          : '';
        const title = (e.getAttribute('title') ?? '').trim();
        const content = e.matches(NAMED_BY_CONTENT)
          ? (e.textContent ?? '').trim() || (e.querySelector('svg title')?.textContent ?? '').trim()
          : '';
        const labelled =
          e instanceof HTMLInputElement || e instanceof HTMLSelectElement ? (e.labels?.length ?? 0) > 0 : false;
        // a scroll region (a div with a tab stop and no role of a control) has no name from its content: a name is its label
        const region =
          e.matches(NAMED_BY_CONTENT) ||
          ['input', 'select', 'textarea', 'h1', 'h2', 'h3', 'h4', 'dialog'].includes(e.localName)
            ? ''
            : 'region';
        if (region === 'region' ? !label && !byText : !label && !byText && !title && !content && !labelled)
          found.push(`${e.localName}.${[...e.classList].join('.')}${e.id ? `#${e.id}` : ''}`);
      }
    };
    walk(document);
    return found;
  });

test.describe('every tab stop has a name', () => {
  test('on the Review, the header bar’s chip strip included', async ({house}) => {
    await openReview(house);
    await expect(house.root().locator('#pane-review hp-header-bar')).toBeVisible();
    expect(await unnamed(house)).toEqual([]);
  });
});

test.describe('the error toast in dark', () => {
  test.use({houseOpts: {cfg: PRICED, time: AFTERNOON, theme: 'dark'}});

  test('holds 4.5:1 for its message and for Dismiss', async ({house}) => {
    await house.failNext('scene.turn_on');
    await house.root().locator('#hscenes hp-scene-tiles').getByRole('button').filter({hasText: 'Movie night'}).click();
    const toast = house.root().locator('hp-toast #toast');
    await expect(toast).toContainText("Didn't work");
    // the toast's own motion, finished
    await house.page.waitForTimeout(500);
    const [message, dismiss] = await house.page.evaluate(() => {
      const t = document
        .querySelector('home-panel')!
        .shadowRoot!.querySelector('hp-toast')!
        .shadowRoot!.querySelector('#toast')!;
      const cv = new OffscreenCanvas(1, 1).getContext('2d', {willReadFrequently: true})!;
      const rgba = (css: string) => {
        cv.clearRect(0, 0, 1, 1);
        cv.fillStyle = css;
        cv.fillRect(0, 0, 1, 1);
        return [...cv.getImageData(0, 0, 1, 1).data];
      };
      const over = (top: number[], under: number[]) => {
        const a = top[3] / 255;
        return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a));
      };
      const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
      const ratio = (a: number[], b: number[]) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
      };
      const ground = over(rgba(getComputedStyle(t).backgroundColor), [0, 0, 0, 255]);
      const btn = t.querySelector('.tdis')!;
      const btnGround = over(rgba(getComputedStyle(btn).backgroundColor), ground);
      return [
        ratio(over(rgba(getComputedStyle(t).color), ground), ground),
        ratio(over(rgba(getComputedStyle(btn).color), btnGround), btnGround),
      ];
    });
    expect(message, 'the message on the red bar').toBeGreaterThanOrEqual(4.5);
    expect(dismiss, 'Dismiss on its fill').toBeGreaterThanOrEqual(4.5);
  });
});
