// The household's words for a health issue: the catalog's line for each id of the four kept areas, the one message of the `coverage_*` family, and
// "{component} needs a look" for an id the panel does not know yet. Expected strings are literals, in both languages.
import {describe, expect, test} from 'vitest';
import {issueWords, ISSUE_IDS} from '../../../src/core/i18n/issue-words.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';

const en = createMessages({language: 'en', tag: 'en-CA'}).t;
const fr = createMessages({language: 'fr', tag: 'fr-CA'}).t;

describe('issueWords', () => {
  test('an id the catalog words reads its line, in each language', () => {
    expect(issueWords('wan_down', '', en)).toBe('The internet line is down');
    expect(issueWords('internet_both', 'Primary', en)).toBe("The internet can't be reached");
    expect(issueWords('dns_slow', '', en)).toBe('Websites are slow to look up');
    expect(issueWords('wan_down', '', fr)).toBe('La ligne Internet est coupée');
  });

  test('the coverage family says the component can not be checked', () => {
    expect(issueWords('coverage_gateway', 'Gateway', en)).toBe("Gateway can't be checked");
    expect(issueWords('coverage_gateway', 'Gateway', fr)).toBe('Impossible de vérifier Gateway');
  });

  test('an id the panel does not know reads that its component needs a look', () => {
    expect(issueWords('brand_new_rule', 'Hall AP', en)).toBe('Hall AP needs a look');
    expect(issueWords('brand_new_rule', 'Hall AP', fr)).toBe('Hall AP demande un coup d’œil');
  });

  test('knows the eighteen ids of the four kept areas, and none of the home server’s', () => {
    expect(ISSUE_IDS).toHaveLength(18);
    for (const id of ['nas_raid', 'disk1_hot', 'storage_full', 'container_missing', 'app_down'])
      expect(ISSUE_IDS).not.toContain(id);
  });
});
