// Arrange 17 (spec 40, ticket C17): what a screen reader hears while a page is arranged, in the two languages, for the six things a person does: enter, move, resize, remove, add and finish. The words are written out
// here, not read from the panel's strings, so that a word changed by mistake in either language fails. The frame's polite live region says the first five but the add (a modal sheet's region is not heard from outside it, so the
// library has its own, which says the add); Done is said by the frame again once the sheet is closed.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

/** a name and a size's words, then what is said: each is a fixed text of the language, with `{at}` and `{of}` for the place of the item that moved */
const WORDS = {
  en: {
    enter: 'Edit mode',
    // Who's home on a phone; a tablet has no such card (the header's people say it), so the smart stack there
    move: (name: string, at: number, of: number) => `${name}, position ${at} of ${of}`,
    name: {phone: "Who's home", tablet: 'Smart stack'},
    size: {s: 'small', w: 'wide', l: 'large', row: 'full row'},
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
    move: (name: string, at: number, of: number) => `${name}, position ${at} sur ${of}`,
    name: {phone: 'Qui est à la maison', tablet: 'Pile intelligente'},
    size: {s: 'petit', w: 'large', l: 'grand', row: 'pleine largeur'},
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
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');
/** the card that is moved and resized: Who's home on a phone, the smart stack on a tablet, and the sizes it goes through */
const ITEM = () => (cls() === 'phone' ? 'card:people' : 'card:stack');
const SIZES = () => (cls() === 'phone' ? (['w', 'row'] as const) : (['s', 'w', 'l'] as const));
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
      const name = say.name[cls()];
      const at = before.findIndex(i => i.key === ITEM());
      await item(house, ITEM()).focus();
      await house.page.keyboard.press('ArrowRight');
      await expect(frameLive(house)).toHaveText(say.move(name, at + 2, before.length));

      // resize: the handle goes to the card's next size, and the region says the item and the size now
      const sizes: readonly string[] = SIZES();
      const size = (await items(house)).find(i => i.key === ITEM())!.size;
      const next = sizes[(sizes.indexOf(size) + 1) % sizes.length] as keyof typeof say.size;
      await handle(house, ITEM()).click();
      await expect(frameLive(house)).toHaveText(`${name}, ${say.size[next]}`);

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
