// The ids of the sheets Network asks the shell for, and the reader of what a card asks to show, for the cards, the pane and the registry.
// Pattern: named constants for the `<owner>.<name>` ids of ADR 0021, so a sheet is asked for by a name the compiler checks, and a reader that turns the sheet host's `unknown` detail back into a device's id.
// Must not: hold anything but ids and their readers, or be imported by the shell for more than naming a sheet.

/** A gateway's or a switch's ports as on its front panel, over the screen on every shape: its request says which device (`{key: <device registry id>}`), and the sheet draws it. */
export const SWITCH_SHEET = 'network.switch';

/** The device registry id the switch sheet shows, or undefined for any other detail. */
export const switchKeyOf = (detail: unknown): string | undefined => {
  const key = (detail as {key?: unknown} | null | undefined)?.key;
  return typeof key === 'string' && key ? key : undefined;
};

/** The Internet detail: how fast the internet answered, how fast it carried and the speed tests, over a day, a week, a month and a year, in a sheet over the screen on every shape. It needs no detail: there is one internet. */
export const INTERNET_SHEET = 'network.internet';
