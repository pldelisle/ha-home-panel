// Arrange 17 (spec 40, ticket C17): what a screen reader hears while a page is arranged, in the two languages, for the six things a person does: enter, move, resize, remove, add and finish. The words are written out
// here, not read from the panel's strings, so that a word changed by mistake in either language fails. The frame's polite live region says the first five but the add (a modal sheet's region is not heard from outside it, so the
// library has its own, which says the add); Done is said by the frame again once the sheet is closed.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

/** a name and a size's words, then what is said: each is a fixed text of the language, with `{at}` and `{of}` for the place of the item that moved */
const WORDS = {
  en: {
    enter: 'Edit mode',
    move: (at: number, of: number) => `Who's home, position ${at} of ${of}`,
    resized: {w: "Who's home, wide", row: "Who's home, full row"},
    removed: 'Removed, undo available',
    added: 'Added Dinner',
    done: 'Done',
    add: 'Add',
    close: 'Close',
    bar: 'Edit this page',
    dialog: 'Add to this page',
  },
  fr: {
    enter: 'Mode modification',
    move: (at: number, of: number) => `Qui est à la maison, position ${at} sur ${of}`,
    resized: {w: 'Qui est à la maison, large', row: 'Qui est à la maison, pleine largeur'},
    removed: 'Retiré, annulation possible',
    added: 'Ajouté : Dinner',
    done: 'Terminé',
    add: 'Ajouter',
    close: 'Fermer',
    bar: 'Modification de la page',
    dialog: 'Ajouter à cette page',
  },
} as const;

const pane = (house: House) => house.root().locator('hp-home-pane');
/** the frame's live region, the one the edit controller speaks through */
const frameLive = (house: House) => house.root().locator('.app > .sr[role="status"]');
const item = (house: House, key: string) => house.root().locator(`#hhome > [data-key="${key}"]`);
const handle = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"] .handle`);
const badge = (house: House, key: string) => house.root().locator(`hp-item-controls .box[data-key="${key}"] .badge`);

const items = (house: House) =>
  house
    .root()
    .locator('#hhome > [data-key]:not([hidden])')
    .evaluateAll(els =>
      els
        .filter(el => el.getAttribute('data-key') !== 'heading:rooms')
        .map(el => ({key: el.getAttribute('data-key')!, size: el.getAttribute('data-size')!})),
    );

for (const lang of ['en', 'fr'] as const) {
  const say = WORDS[lang];
  test.describe(`what a screen reader hears, in ${lang === 'en' ? 'English' : 'French'}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang, frenchAreas: lang === 'fr'}});

    test('entering, a move, a resize, a removal, an add and Done are each said in one polite region', async ({
      house,
    }) => {
      await house.tab('home');
      const before = await items(house);

      // the region is a polite status the frame owns: it was there, empty, before it had anything to say
      await expect(frameLive(house)).toHaveAttribute('aria-live', 'polite');
      await expect(frameLive(house)).toHaveText('');

      // enter: from the Settings popup
      await house.root().locator('#gear').click();
      await house.root().locator('[data-edit]').click();
      await expect(pane(house)).toHaveAttribute('editing');
      await expect(frameLive(house)).toHaveText(say.enter);

      // move: the arrow key on the item, one place later, with its name and its place of how many
      const at = before.findIndex(i => i.key === 'card:people');
      await item(house, 'card:people').focus();
      await house.page.keyboard.press('ArrowRight');
      await expect(frameLive(house)).toHaveText(say.move(at + 2, before.length));

      // resize: the handle goes to the other size of Who's home, and the region says the item and the size now
      const size = (await items(house)).find(i => i.key === 'card:people')!.size as 'w' | 'row';
      const next = size === 'w' ? 'row' : 'w';
      await handle(house, 'card:people').click();
      await expect(frameLive(house)).toHaveText(say.resized[next]);

      // remove: the badge, and the words say that Undo is there
      await badge(house, 'card:weather').click();
      await expect(frameLive(house)).toHaveText(say.removed);

      // add: the library's own region says it, since the frame's is outside the modal sheet
      await house.root().getByRole('toolbar', {name: say.bar}).getByRole('button', {name: say.add}).click();
      const sheet = house.root().locator('hp-library-sheet');
      await expect(sheet.getByRole('dialog', {name: say.dialog})).toBeVisible();
      await sheet.locator('.arow[data-key="scene:scene.dinner"]').click();
      await expect(sheet.locator('[role="status"][aria-live]')).toHaveText(say.added);
      await sheet.getByRole('button', {name: say.close}).click();
      await expect(sheet.getByRole('dialog')).toBeHidden();

      // done: the button of the bar
      await house.root().getByRole('button', {name: say.done}).click();
      await expect(pane(house)).not.toHaveAttribute('editing');
      await expect(frameLive(house)).toHaveText(say.done);
    });
  });
}
