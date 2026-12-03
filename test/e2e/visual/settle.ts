// Before a screenshot: the page at rest. The pointer leaves for the page's corner (a tap leaves it over whatever it hit, whose hover or
// press state then shows in one run and not the next), every finite animation and transition in every shadow root ends (a tile's press
// shrink, a sheet's rise, a state layer's spring), and two frames pass so what they last changed is painted, glass and its blur included.
// An infinite animation (a live dot's pulse) is left to the screenshot's own pause. Shared by the visual specs (#553, #118, #521).
import type {House} from '../fixtures';

export const settled = async (house: House): Promise<void> => {
  await house.page.mouse.move(0, 0);
  await house.page.evaluate(async () => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++)
      for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const running = roots
      .flatMap(r => r.getAnimations())
      .filter(a => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(running.map(a => a.finished.catch(() => undefined)));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
};
