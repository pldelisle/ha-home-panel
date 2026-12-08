// Before a screenshot: the page at rest. The pointer leaves for the page's corner (a tap leaves it over whatever it hit, whose hover or
// press state then shows in one run and not the next), every finite animation and transition in every shadow root ends (a tile's press
// shrink, a sheet's rise, a state layer's spring), and two frames pass so what they last changed is painted, glass and its blur included.
// An infinite animation (a live dot's pulse) is left to the screenshot's own pause. Shared by the visual specs (#553, #118, #521).
// A test that paused the page's clock (house.clock.pauseAt) passes `paused`: the paused clock holds requestAnimationFrame too, so the two
// frames are run on that clock (a few milliseconds of it) instead of awaited, which would never come.
import type {House} from '../fixtures';

export const settled = async (house: House, {paused = false}: {paused?: boolean} = {}): Promise<void> => {
  await house.page.mouse.move(0, 0);
  await house.page.evaluate(async paused => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++)
      for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const running = roots
      .flatMap(r => r.getAnimations())
      .filter(a => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(running.map(a => a.finished.catch(() => undefined)));
    if (!paused) await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, paused);
  if (paused) await house.clock.runFor(34);
};

// Whether the panel still holds something laid out but unseen until its saved order or config arrives (each at most a second and a half):
// Home's grid and a dashboard's grid (`data-unsettled`), the dock, the panes (`data-pending`) and the whole app (`data-config-held`).
// A held pane is visible to Playwright while its grid is `visibility: hidden`, and two reads of it are equal and nearly empty, so the sweep and the WebKit screenshots wait it out
// first (WebKit, slower, holds it longer). Through every open shadow root, as the collector reads.
export const heldUnseen = (house: House) =>
  house.page.evaluate(() => {
    const held = '[data-unsettled], [data-pending], [data-config-held]';
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) {
      if (roots[i].querySelector(held)) return true;
      for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    }
    return false;
  });
