// The ids of the sheets Network asks the shell for, and the reader of what a card asks to show, for the cards, the pane and the registry.
// Pattern: named constants for the `<owner>.<name>` ids of ADR 0021, so a sheet is asked for by a name the compiler checks, and a reader that turns the sheet host's `unknown` detail back into the key a card named.
// Must not: hold anything but ids and their readers, or be imported by the shell for more than naming a sheet.

/** A gateway's or a switch's ports as on its front panel, over the screen on every shape: its request says which device (`{key: <device registry id>}`), and the sheet draws it. */
export const SWITCH_SHEET = 'network.switch';
/** An access point's sheet (its devices, airtime, retries, uptime, CPU and memory and firmware), over the screen on every shape: its request says which (`{key: <device registry id>}`), and the sheet draws it, only while it is open. */
export const AP_SHEET = 'network.ap';
/** A Wi-Fi network's history (its device count over a day, a week, a month and a year), over the screen on every shape: its request says which (`{key: <the entity id of its device count>}`), and the sheet draws it, only while it is open. */
export const TILE_SHEET = 'network.tile';

/** The key a card asked for: a device registry id or a Wi-Fi network's entity id; undefined for any other detail. */
const keyOf = (detail: unknown): string | undefined => {
  const key = (detail as {key?: unknown} | null | undefined)?.key;
  return typeof key === 'string' && key ? key : undefined;
};

/** The device registry id the switch sheet shows, or undefined for any other detail. */
export const switchKeyOf = keyOf;
/** The device registry id the access point's sheet shows, or undefined for any other detail. */
export const apKeyOf = keyOf;
/** The entity id of the Wi-Fi network whose history the sheet shows, or undefined for any other detail. */
export const tileKeyOf = keyOf;
/** The Internet detail: how fast the internet answered, how fast it carried and the speed tests, over a day, a week, a month and a year, in a sheet over the screen on every shape. It needs no detail: there is one internet. */
export const INTERNET_SHEET = 'network.internet';
/** The connection map (spec 54): every device of the house and the path it takes to reach Home Assistant, over the screen on every shape. It needs no detail: it is the whole house, and the sheet keeps its own filters and choice while it is open. */
export const CONNECTIONS_SHEET = 'network.connections';
