# Spec 33: The Home sentence. One or two plain sentences under the greeting: a lead from the Status checks and up to three clauses about the car, the doors and the lights, written by rules

Parent: none; idea 7 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #561.
Depends on: nothing open; it reads the Status checks and the live activities (spec 22), the providers (ADR 0025) and the catalogs (ADR 0013), all of which exist. Decision: [ADR 0058](../adr/0058-homes-sentence-is-folded-by-rules.md).
Blocks: nothing; spec 34 (the Morning brief, #586) lands after it and touches the same catalogs, glossary and Home baselines.
Ships as: one pull request holding the tickets #575 to #578 (the spec and the ADR, the pure half, the tracer, the switch). Updated 2026-12-04 for the v3 look: the sentence sits in Home's glass header bar on a tablet, the lights are counted as the bar's capsule counts them, and the key has a House settings field.

## Parent

Idea 7 of `docs/ideas-what-apple-would-do.md` ("Plain-language status"). It follows no open spec: it reads the Status checks and the live activities (spec 22), the providers (ADR 0025) and the catalogs (ADR 0013), all of which exist. It lands before spec 34 (the Morning brief), which touches the same catalogs, the same glossary and the same Home baselines; the two share no code. One new ADR: "Home's sentence is folded by rules from the Status checks and a chain of clauses". To be committed as `docs/specs/33-home-sentence.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** Home opens on a greeting and a line of figures: the date, two temperatures and, when something is wrong, "1 item needs attention". Whether the house is fine is spread over the tiles: the car's on Car, the doors on Security, the lights on Lights. The count says that something needs a look and not what; finding out takes a tap on the pill and a read of the Status checks. Nobody walking past the wall tablet learns "all is well" in one glance.

**The owner.** The panel already computes every fact such a glance needs: the Status checks know what is wrong, the live activities know when the car will be full. A sentence that says them must never state something the tiles do not, and must not need a language model: it is on screen all day, in two languages, on a tablet that may be offline from everything but Home Assistant.

**The maintainer.** A sentence built by gluing fragments in code is the classic translation bug: word order, plurals and the French agreement differ. It also tends to grow by one `if` per idea until nobody can say what it will print.

## Solution

Under the greeting's line, on Home, the panel writes the **Home sentence**: one or two short sentences in the panel's language that say how the house is, the way a person would.

- "All good. Car reaches 80% by 6:00 am, doors closed, 2 lights on."
- "Patio door open for 12 min. Car at 64%, 1 door open, lights off."
- "Heat pump offline, and 1 other thing needs attention. Hilo challenge until 8:00 pm, car at 64%, doors closed."

It has two parts:

1. The **lead** comes from the Status checks. Nothing needs attention: "All good." One item: its title. Several: the first item's title (a critical one first) and how many others there are.
2. The **clauses** come from a short ordered list of rules, each about one subject the house has: a Hilo challenge in progress, the car, the doors, the lights. A rule about something the house lacks says nothing. At most three clauses show, in the list's order.

The sentence is text, not a control: it switches nothing and opens nothing. With it on screen the greeting's line stops repeating the count ("1 item needs attention"), since the lead says more. A house with no car, no door sensor, no light tile and nothing wrong has no sentence at all, and its Home looks as it does today. The house's admin turns it off with one config key.

## User Stories

1. As a household member, I want one sentence on Home that says how the house is, so that I know without opening a tab.
2. As a household member, I want "All good." first when nothing needs attention, so that the good news is the first word.
3. As a household member, I want the sentence to name what is wrong when one thing is, so that I do not open the Status checks to find out.
4. As a household member, I want the most serious problem named first when several are, so that I read the critical one.
5. As a household member, I want to be told how many other things need attention, so that I know the pill has more.
6. As a household member, I want the sentence to say when the car will reach its limit while it charges, so that I know it will be ready.
7. As a household member, I want the car's charge when it is not charging, so that I know whether to plug it in.
8. As a household member, I want "doors closed" or how many are open, so that I leave or go to bed reassured.
9. As a household member, I want how many lights are on, or "lights off", so that I spot a room left lit.
10. As a household member, I want a Hilo challenge in progress said with its end time, so that I know why the house is cooler.
11. As a household member, I want at most three clauses, so that the sentence stays a sentence.
12. As a household member, I want the sentence to follow the house within seconds of a change, so that it is never stale.
13. As a household member, I want times and percentages written as on every other tab, so that "6:00 am" and "80%" read the same everywhere.
14. As a household member, I want the sentence on the phone as well, wrapping to two lines at most, so that Home says the same thing on every screen.
15. As a household member, I want the line of figures to stop repeating the attention count when the sentence says it, so that nothing is said twice.
16. As a household member, I want the sentence only on Home, as the greeting is, so that the other tabs keep their slim header.
17. As a French-speaking user, I want the whole sentence in French with French word order, plurals and agreements, so that it reads as written by a person.
18. As a French-speaking user, I want times in the 24-hour form my profile uses, so that "6 h 00" is not "6:00 am".
19. As a large-text user, I want the sentence to wrap without clipping or pushing the chips off screen, so that it stays readable.
20. As a screen-reader user, I want the sentence read once as text after the greeting, so that I hear the house's state on arrival.
21. As a screen-reader user, I want it not announced again every time a figure changes, so that the panel does not chatter.
22. As a keyboard user, I want the sentence to take no tab stop, so that it does not slow the way to the chips.
23. As the owner, I want every word of the sentence to come from a rule I can read, so that it never says what the tiles do not.
24. As the owner, I want no model and no network call behind it, so that it costs nothing and works all day.
25. As the owner, I want the sentence to control nothing, so that the house rule of monitoring only holds.
26. As the owner, I want a problem said in the sentence with the same words as its Status check, so that the two never disagree.
27. As an adopter, I want no sentence on a house that has none of its subjects and nothing wrong, so that a small house is not told "All good." about nothing.
28. As an adopter, I want each clause to appear only for what my house has, so that a house without a car never reads about one.
29. As an adopter, I want one config key that turns the sentence off and gives the line its count back, so that I keep today's header if I prefer it.
30. As an adopter, I want a config error when that key is not a boolean, so that a typo is said and not ignored.
31. As a maintainer, I want the sentence as one pure function of the inputs the Status checks already read, so that every wording is tested by calling it.
32. As a maintainer, I want each clause as a named rule in an ordered list, so that a fifth clause is one function, one line and one test.
33. As a maintainer, I want every message whole in the catalogs with its parameters, so that no code joins words.
34. As a maintainer, I want the list of clauses joined by the locale's own list format, so that the separator is not a literal comma in code.
35. As a maintainer, I want the bare test house's baselines unchanged and the full test house's Home baselines re-recorded once and listed, so that the visual change is exactly this spec's.
36. As a maintainer, I want the count's old path (the line's fourth part) kept behind the config key and tested, so that turning the sentence off is a tested state and not a leftover.

## Implementation Decisions

### The decision this spec records (new ADR)

**Home's sentence is folded by rules from the Status checks and a chain of clauses.** The lead is a fold over the Status checks' items; the clauses are a second chain in the form the checks and the smart stack already use (Chain of Responsibility in its collecting form, Gamma et al.). Every word is a catalog message. The consequences the ADR states:

- The sentence can never disagree with the Status checks: the lead is their first item's title, not a second wording.
- It needs no model, no history and no network: it is a function of the current states.
- Its vocabulary is closed: a new subject is a new rule and two catalog entries, reviewed like any code.
- The price: it cannot say anything nobody wrote a rule for, and three clauses is a hard cap.

The alternatives the ADR rejects: a language model writing the line (idea 27's approach: a cost and a privacy exposure for a sentence shown all day, and no guarantee it matches the tiles), a template per combination of states (the combinations multiply), and fragments joined in code (untranslatable).

### Where it lives

- The sentence belongs to the feature that owns the Status checks and the live activities, since its lead is theirs. That feature's inputs gain one reading, the light tiles and whether each has a light on, from the provider the Lights tab and the smart stack already read (ADR 0025); its list of ids gains the lights'.
- The feature's view model gains `sentence: string | null`. Pattern: Presentation Model (Fowler): the element draws the string and holds no rule.
- A new element of that feature draws the sentence. It uses the reading the pill and the popup share (a Lit reactive controller composed of the kit's controllers), so the subscription is per element (ADR 0012) and no fourth recipe exists. It is active only while Home is the tab shown.
- The shell's greeting places that element under its line, as the shell's header already places the feature's pill. The shell composes; the feature does not know where it is drawn. Under Liquid Glass on a tablet the greeting is the first part of Home's glass header bar (spec 30 ticket A6), so the sentence sits in the bar, under the line, in the greeting's box (which gives way before the people, the capsules and the controls); on a phone it sits under the line in the greeting's row; Material keeps its plain header. Its colour and type are the line's tokens (`--fg2`, `--fg` on light glass; Material's body type role), never a hard-coded colour.

### The lead

A pure function of the checks' items (already ordered by the chain) with three whole messages:

- no item: "All good."
- one item: "{title}."
- several: "{title}, and {n} other thing(s) need(s) attention.", where the title is the first critical item's, else the first item's, and `n` is the others' count with ICU plural rules.

The title is the check's own, unchanged. A title that already ends a sentence is not given a second full stop.

### The clauses

```ts
interface Clause {
  key: string;
  /** Null: the house has no such subject, or the lead already says it. */
  run(inputs: LiveInputs, context: {eta: number | null; lead: CheckItem | null}, deps: ClauseDeps): string | null;
}
```

The chain, in order, and what each says:

| Clause      | Applies when                                                  | Says                                                                                                                                                               |
| ----------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `challenge` | a Hilo challenge is in its reduction phase                    | "Hilo challenge until {time}"                                                                                                                                      |
| `car`       | the house has a car whose charge reports                      | charging with an estimate: "car reaches {limit}% by {time}"; charging without one: "car charging, at {n}%"; else "car at {n}%"                                     |
| `doors`     | the house has a door sensor, and the lead is not an open door | "doors closed", or "{n} door(s) open"                                                                                                                              |
| `lights`    | the house has a light tile                                    | "lights off", or "{n} light(s) on", counted as the header bar's lights capsule and Home's Lights tile count them (each light of the Lights tab's tiles that is on) |

- The first three that apply are kept (`MAX_CLAUSES = 3`), in chain order.
- The car's estimate is the one the car's live activity already computes (Ford's own estimate, else the battery's capacity at the charger's power); the clause reuses that function and does not restate it.
- The clauses are joined by a new formatter over the platform's list format (unit type, short style), so the separator is the locale's. The joined list goes into one catalog message that makes it a sentence; its first letter is upper-cased by the existing helper.
- The whole is one last message, "{lead} {clauses}".
- An item with no clause: the lead alone. No item and fewer than two clauses: `null`, and the element draws nothing (see Further Notes).

### The greeting's line and the config

- The config gains `home_sentence`, an optional boolean, on by default. Parsed by the one schema (ADR 0015); anything but a boolean is a config problem at its path. House settings draws it as a yes/no field in its House section (ADR 0055), and saved options carry it as any other key (ADR 0054).
- On: the element is drawn and the line's fourth part (the attention count) is not. Off: no element, and the line says the count as today. The count's path through the shell stays for that case.
- The sentence is plain text in the header's first block: no button, no link, no live region, no tab stop. It wraps to at most two lines on a phone and three at the largest text size, then ends in an ellipsis; its full text is its accessible text.

### What does not change

- The Status checks, their order, their thresholds and their words.
- The pill and the popup.
- The bare test house's Home: it has one light and nothing else, and a sentence needs at least two clauses or a problem (see Further Notes), so it gets none and keeps its baselines.

## Testing Decisions

A good test here calls the function with a house and reads the sentence, or looks at Home as a person does. It never asserts on a private helper or the order of internal calls.

- **Pure seam (ADR 0005).** The lead, each clause and the whole sentence are tested by calling them with literal inputs in English and French: all clear, one item, a critical item behind a warning, the car charging with and without an estimate, a door open as the lead (the doors clause silent), four clauses applying (three kept), a house with nothing (null). Prior art: the Status checks' and the smart stack's rule tests, and the home line's test.
- **The formatter.** The list format in both languages, one, two and three parts. Prior art: the formatters' tests and the format-equivalence test.
- **The config.** `home_sentence` true, false, absent and a wrong type. Prior art: the config tests.
- **The hass seam.** End-to-end on the full test house: the sentence under the greeting on Home, on tablet and phone, in both languages; it changes when a door opens (a new `hass`); it is absent on another tab and on the bare house; with `home_sentence: false` the line says the count again. Prior art: the Home, header and status-text specs.
- **Accessibility and fit.** The sentence is in the accessibility tree as text, takes no tab stop, passes contrast, and wraps without clipping at the largest text size. Prior art: the a11y and labels-fit specs.
- **Baselines.** The full test house's Home baselines are re-recorded once (the tabs spec's `home-*`, the Material spec's `material-home-*`, and any other baseline that shows the full house's Home header, such as Home's arranging and wide-screen baselines) and listed by name in the PR; `bare-home-*` and every non-Home baseline MUST NOT change.

## Out of Scope

- A sentence written by a language model (idea 27), and any use of history.
- Who is home (the Who's home chips sit under the greeting), the weather (the chip beside it), the water heater and the heat pump as clauses.
- Tapping the sentence to open the Status checks.
- The sentence on the idle clock, in a room view or on another tab.
- Speaking it aloud.
- Changing a Status check's wording or threshold.

## Further Notes

- The bare test house has one light and nothing else. So that its baselines stay as they are, and because "All good. Lights off." about a house the panel knows almost nothing of is noise, the sentence is `null` when no item needs attention and fewer than two clauses apply. The rule is tested and stated in the ADR.
- The count in the line and the lead are the same number from the same items; with the sentence on, only the lead says it.
- Spec 34's Morning brief is a separate surface (a sheet on the first wake of the morning). It does not reuse this sentence in code.
- The idea's example, "Car reaches 80% by 6 am, doors closed, 2 lights on", is this spec's first acceptance example word for word, but for the time's format, which is the profile's.
