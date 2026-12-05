// What's new's fixtures (spec 42, Install 16): the running release and the one before it, read from the repository's own changelog and package.json so the specs follow every release,
// and the person's user data that says which release they last saw.
import {readFileSync} from 'node:fs';
import {expect, type House} from './fixtures';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** The versions the changelog has a section for, newest first. */
export const RELEASES: string[] = [...read('../../CHANGELOG.md').matchAll(/^## (\d+\.\d+\.\d+\S*)/gm)].map(m => m[1]);

/** The version the build says it is (package.json), which the panel compares with what the person saw. */
export const CURRENT: string = (JSON.parse(read('../../package.json')) as {version: string}).version;

/** The release before the running one: a person who last saw it is one update behind. */
export const BEHIND: string = RELEASES[Math.max(RELEASES.indexOf(CURRENT), 0) + 1];

/** The person's user data with `seen_version` as given. */
export const seen = (version: string) => ({home_panel: {seen_version: version}});

/** What's new's chunk, as the build names it. */
export const WHATS_NEW_CHUNK = /\/chunks\/whats-new-[^/]*\.js/;

/** What's new's sheet, by its heading: "What's new" in English, "Nouveautés" in French. */
export const whatsNewDialog = (house: House, name = "What's new") => house.root().getByRole('dialog', {name});

/** The writes the panel made to the person's user data. */
export const userWrites = (house: House) => house.ws.filter(m => m.type === 'frontend/set_user_data');

/** The `seen_version` of the person's last write, once there is one. */
export const lastSeen = (house: House) =>
  (userWrites(house).at(-1)?.value as {seen_version?: string} | undefined)?.seen_version;

/** The sheet is closed and gone from the screen. */
export const expectClosed = (house: House, name?: string) => expect(whatsNewDialog(house, name)).toBeHidden();
