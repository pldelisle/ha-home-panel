// The Review's summary written by AI (spec 45, Review 17): what the household's AI Task is told (`summaryInstructions`), the shape it fills in (`summaryStructure`), its reply read (`parseSummary`)
// and checked number by number against the observations it was given (`checkSummary`), and the observations' hash a kept text is matched by (`observationsHash`).
// Pattern: a prompt as a pure function of its inputs and a check at the edge (ADR 0040, "The model plans, the panel computes": here the model only phrases, and nothing it writes is shown
// unless each of its numbers is one the panel computed); parse, don't validate (King, 2019) for the reply.
// Must not: call a model, read the clock or an `Intl` default, put an entity id or a room name in the text (the observations hold neither), or show a reply the check refused.
import type {AiTaskStructure} from '../../core/ha.ts';

/** How long the summary may wait for the AI Task, as a question of Ask may. */
export const SUMMARY_TIMEOUT_MS = 30_000;

/** The most words the summary may have, as the instructions ask. */
export const SUMMARY_WORDS = 100;

/** The language the model is asked to write in, by the panel's language; any other is English. */
const LANGUAGES: Record<string, string> = {en: 'Canadian English', fr: 'Canadian French (Québec)'};

/** The language named in the instructions for the panel's language. */
export const languageName = (language: string): string => LANGUAGES[language] ?? LANGUAGES.en;

/** The text the AI Task is given: the rules, the household's own words when the settings have some, and the observations, one per line. */
export function summaryInstructions(observations: readonly string[], language: string, extra: string | null): string {
  const own = extra?.trim();
  return [
    "You write a short summary of a household's energy review from the observations below.",
    `Write in ${languageName(language)}.`,
    `Write two short paragraphs, at most ${SUMMARY_WORDS} words in all, as plain text: no title, no list, no Markdown.`,
    'Pick the three or four most notable observations.',
    'Use only numbers that are in the observations, as they are or rounded, and keep the direction they give (more, less, about the same).',
    'Calculate nothing: no sum, difference, average or percentage of your own.',
    'Add no cause, advice, praise or judgement: say what happened, not why, and not what to do.',
    ...(own ? ['', `The household adds: ${own}`] : []),
    '',
    'Observations:',
    ...observations.map(line => `- ${line}`),
  ].join('\n');
}

/** The one field the AI Task fills in: the text. */
export const summaryStructure = (): AiTaskStructure => ({
  text: {
    selector: {text: {multiline: true}},
    description: `The summary: two short paragraphs, at most ${SUMMARY_WORDS} words.`,
    required: true,
  },
});

/** The reply's text, trimmed, or null when it has none: a record with `text`, or a bare string. */
export function parseSummary(reply: unknown): string | null {
  const text =
    typeof reply === 'string'
      ? reply
      : typeof reply === 'object' && reply !== null && typeof (reply as {text?: unknown}).text === 'string'
        ? (reply as {text: string}).text
        : null;
  const trimmed = text?.trim();
  return trimmed ? trimmed : null;
}

/** A number of a text: its value without its sign, and how many decimals it was written with. */
export interface TextNumber {
  value: number;
  decimals: number;
}

// a run of digits with what may sit inside a number: grouping (a comma, a point, a space, a no-break or a thin space) and the decimal mark
const RUN = /\d(?:[\d.,\u00a0\u202f\u2009 ]*\d)?/g;
const SPACES = /[\u00a0\u202f\u2009 ]/;

/**
 * Every number of a text, signs left out (the words say the direction). In English a comma before three digits groups thousands and a point is the decimal mark;
 * in French a comma is the decimal mark (a point is read as one too). A space of any kind groups thousands when three digits follow it and at most three come before.
 */
export function numbersIn(text: string, language: string): TextNumber[] {
  const found: TextNumber[] = [];
  for (const [run] of text.matchAll(RUN)) {
    // split where a space does not group: "2025 928" is two numbers, "1 234" one
    const parts: string[] = [];
    // whether the last part can take another group: digits alone, one to three of them or groups of three after them
    let open = false;
    for (const piece of run.split(SPACES)) {
      if (open && /^\d{3}(?:[.,]\d+)?$/.test(piece)) {
        parts[parts.length - 1] += piece;
        open = /^\d{3}$/.test(piece);
      } else {
        parts.push(piece);
        open = /^\d{1,3}$/.test(piece);
      }
    }
    for (const part of parts) {
      // a mark at the end is the sentence's ("928."), not the number's
      const bare = part.replace(/[.,]+$/, '');
      if (bare) found.push(...readNumber(bare, language));
    }
  }
  return found;
}

function readNumber(raw: string, language: string): TextNumber[] {
  let text = raw;
  if (language === 'fr') text = text.replace(/,/g, '.');
  else text = text.replace(/,(?=\d{3}(?:\D|$))/g, '');
  // what is left with more than one mark is not one number ("1.2.3", "3,4,5"): each part is
  const pieces = text.split(/[.,]/);
  if (pieces.length > 2) return pieces.filter(Boolean).map(piece => ({value: Number(piece), decimals: 0}));
  const [whole, fraction = ''] = pieces;
  return [{value: Number(`${whole}.${fraction || '0'}`), decimals: fraction.length}];
}

/** Whether `observed`, rounded down or up to the decimals `written` has, is `written`'s value. */
const roundsTo = (observed: number, written: TextNumber): boolean =>
  Math.abs(observed - written.value) < 10 ** -written.decimals - 1e-9;

/** The numbers of the reply that are none of the observations' numbers, rounded down or up to the reply's decimals; empty when the reply passes. */
export function uncheckedNumbers(text: string, language: string, observations: readonly string[]): TextNumber[] {
  const known = observations.flatMap(line => numbersIn(line, 'en')).map(n => n.value);
  return numbersIn(text, language).filter(written => !known.some(value => roundsTo(value, written)));
}

/** The reply passes when each of its numbers is one of the observations'. */
export const checkSummary = (text: string, language: string, observations: readonly string[]): boolean =>
  uncheckedNumbers(text, language, observations).length === 0;

/** The observations' hash (FNV-1a, 32 bits, in hex): a kept text whose hash is the observations' now was written from the same figures. */
export function observationsHash(observations: readonly string[]): string {
  let hash = 0x811c9dc5;
  for (const char of observations.join('\n')) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
