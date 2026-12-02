// settingWord: a heat pump's mode, fan speed or preset as the catalog words it.
// Pattern: a pure lookup table at the language seam (ADR 0013), read by the Climate model for the detail's controls and by the tile's model for the heat pump's mode choice, so the two never word a setting twice.
// Must not: import Lit or the DOM, read an entity or state, or hold a word a person reads (a catalog key says it).
import {capitalWords} from '../../core/figures.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';

/**
 * The heat pump's settings the catalog words, by what Home Assistant calls them: the modes, the fan speeds and the presets. Any
 * other is shown capitalised, as the legacy `cap()` did (`heat_cool` and `fan_only` are the legacy `HVAC` table's, which said `Auto` and `Fan`).
 */
const SETTING_WORDS: ReadonlyMap<string, MessageKey> = new Map([
  ['off', 'climate.off'],
  ['heat', 'climate.word.heat'],
  ['cool', 'climate.word.cool'],
  ['auto', 'climate.word.auto'],
  ['heat_cool', 'climate.word.auto'],
  ['dry', 'climate.word.dry'],
  ['fan_only', 'climate.word.fan'],
  ['quiet', 'climate.word.quiet'],
  ['low', 'climate.word.low'],
  ['medium', 'climate.word.medium'],
  ['high', 'climate.word.high'],
  ['boost', 'climate.word.boost'],
  ['eco', 'climate.word.eco'],
  ['comfort', 'climate.word.comfort'],
  ['sleep', 'climate.word.sleep'],
  ['diffuse', 'climate.word.diffuse'],
]);

/** A setting as the catalog words it, else as Home Assistant says it, capitalised. */
export function settingWord(value: string, t: Translate): string {
  const word = SETTING_WORDS.get(value);
  return word ? t(word) : capitalWords(value);
}
