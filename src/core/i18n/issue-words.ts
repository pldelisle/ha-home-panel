// The household's words for an issue of the home health rules: the catalog's line for each id of the four areas the panel shows, one message for the
// `coverage_*` family, and "{component} needs a look" for an id the panel has no word for yet.
// Pattern: a pure function at the language seam (ADR 0013): the rules' stable id is a key into the catalog (`network.issue.<id>`), never English text; the rules' own
// English `detail`, `next` and `badge` labels are never shown because they cannot be translated (spec 27, "The bridge package and its contract"). It is in the core
// because the header's Status checks and the Network page both word an issue, and a feature may not import another (the two-adapters rule, ADR 0025).
// Must not: read the states, the clock or the DOM, word anything but through `t`, or have a word for an issue of the home server (`nas_*`, `disk*`, `storage_*`,
// `container_*`, `app_*`): the provider drops those, so nothing downstream meets them.
import type {MessageKey} from './en.ts';
import type {Translate} from './messages.ts';

const WORDS = {
  dns_failure: 'network.issue.dns_failure',
  dns_failure_v6: 'network.issue.dns_failure_v6',
  dns_ipv6_unverified: 'network.issue.dns_ipv6_unverified',
  dns_slow: 'network.issue.dns_slow',
  https_cloudflare: 'network.issue.https_cloudflare',
  https_google: 'network.issue.https_google',
  https_v6_cloudflare: 'network.issue.https_v6_cloudflare',
  https_v6_google: 'network.issue.https_v6_google',
  icmp_cloudflare: 'network.issue.icmp_cloudflare',
  icmp_google: 'network.issue.icmp_google',
  icmp_v6_cloudflare: 'network.issue.icmp_v6_cloudflare',
  icmp_v6_google: 'network.issue.icmp_v6_google',
  internet_both: 'network.issue.internet_both',
  internet_v6: 'network.issue.internet_v6',
  pihole_api: 'network.issue.pihole_api',
  unifi_devices: 'network.issue.unifi_devices',
  unifi_web: 'network.issue.unifi_web',
  wan_down: 'network.issue.wan_down',
} as const satisfies Record<string, MessageKey>;

/** The issue ids the catalog words one by one (the `coverage_*` family has one message for all, with the component). */
export const ISSUE_IDS: readonly string[] = Object.keys(WORDS);

/**
 * What an issue says: its catalog message, the `coverage_*` family's, or "{component} needs a look" for an id the panel does not know (a new rule shows up before
 * the panel learns it). `component` is a name (data) and goes in as a value; pass the area's name when the rules give none.
 */
export function issueWords(issue: string, component: string, t: Translate): string {
  const known = (WORDS as Record<string, MessageKey | undefined>)[issue];
  if (known) return t(known);
  return t(issue.startsWith('coverage_') ? 'network.issue.coverage' : 'network.issue.other', {component});
}
