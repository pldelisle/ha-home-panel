// The light sheet's ink while its panel is washed in the colour of the room's lights (spec 30, the contrast pass): the secondary text steps toward the first text colour
// through a custom property computed one level up, and the sheet's own grab handle, which reads the secondary colour, is still drawn. A custom property that names itself computes
// to nothing: the text would fall back to the first colour and the handle would vanish, so this reads the computed values and not only the contrast.
import {test, expect} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openOfficeSheet} from './lights';

for (const theme of ['light', 'dark'] as const)
  test.describe(`the washed light sheet, in ${theme}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, theme, frozen: true}});

    test('has a secondary ink of its own and a handle that is drawn', async ({house}) => {
      await openOfficeSheet(house);
      const panel = house.root().locator('#sh-light > .panel');
      await expect(panel).toHaveClass(/\bon\b/);
      const read = await panel.evaluate(el => {
        const style = getComputedStyle(el);
        const plain = getComputedStyle(el.closest('.app') ?? document.body)
          .getPropertyValue('--fg2')
          .trim();
        const handle = getComputedStyle(el.querySelector('.grab')!, '::before').backgroundColor;
        return {ink2: style.getPropertyValue('--fg2').trim(), plain, handle};
      });
      expect(read.ink2, 'the washed panel has a secondary ink').not.toBe('');
      expect(read.ink2, 'and it is not the plain one: it has stepped toward the first text colour').not.toBe(
        read.plain,
      );
      // the grab handle is a phone's (the sheet is a bottom sheet there); a tablet's panel hides it
      if (house.page.viewportSize()!.width < 600)
        expect(read.handle, 'the grab handle has a background').not.toBe('rgba(0, 0, 0, 0)');
      else expect(read.handle).toBeTruthy();
    });
  });
