# 0058: Home's sentence is folded by rules from the Status checks and a chain of clauses

Status: accepted (2026-12-04); takes effect with the tickets of [spec 33](../specs/33-home-sentence.md)

## Context

Home opens on a greeting and a line of figures: the date, two temperatures and, when something is wrong, "1 item needs attention". The count says that something needs a look and not what; whether the car will be ready, whether a door is open and whether a light was left on are spread over the tiles. The panel already computes every fact a one-glance answer needs: the Status checks know what is wrong (spec 22, a chain of named rules), the live activities know when the car will be full, and the Lights tab's provider knows which lights are on.

A sentence that says those facts is on screen all day, in English and French, on a wall tablet that may reach nothing but Home Assistant. It must never state something the tiles and the Status checks do not, and it must read as a person wrote it: word order, plurals and French agreement differ between the two languages.

The alternatives were:

- **A language model writing the line** (idea 27's approach). Rejected: a cost and a privacy exposure for a sentence redrawn all day, and nothing guarantees that its words match the tiles.
- **A template per combination of states.** Rejected: the combinations multiply with every subject (a challenge, the car, the doors, the lights), and most templates would never be read.
- **Fragments joined in code** ("Car at " + n + "%, " + ...). Rejected: untranslatable, the classic word-order and plural bug, and it grows one `if` per idea until nobody can say what it prints.

## Decision

- **The lead is a fold over the Status checks' items**, already in the chain's order: no item is "All good.", one is its title, several are the first critical item's title (else the first item's) and how many others there are. The title is the check's own, so the sentence and the Status checks never word a problem twice.
- **The clauses are a second chain** in the collecting form the Status checks and the smart stack use (Chain of Responsibility, Gamma et al.): a Hilo challenge in its reduction, the car, the doors, the lights. A clause about something the house lacks, or that the lead already says, returns null. The first three that apply are kept (`MAX_CLAUSES`).
- **Every word is a whole catalog message** with its parameters (ICU plurals included). The clauses are joined by the locale's own list format (`Intl.ListFormat`, unit type, short style), passed as one parameter to the message that makes them a sentence; no code joins words.
- **No item and fewer than two clauses is no sentence** (`null`): "All good. Lights off." about a house the panel knows almost nothing of is noise, and the bare test house keeps its look.
- The sentence is a field of the live feature's view model (`sentence: string | null`), drawn by a humble element the shell's greeting places under its line. With it on screen the line drops its count; `home_sentence: false` gives the count back.

## Consequences

- The sentence can never disagree with the Status checks: the lead is their first item's title, not a second wording. The lights clause counts lights as the header bar's capsule and Home's Lights tile count them, so the three say one number.
- It needs no model, no history and no network: it is a pure function of the current states, tested by calling it with a house.
- Its vocabulary is closed: a new subject is one rule, one line in the chain, two catalog entries and a test, reviewed like any code.
- The price: it cannot say anything nobody wrote a rule for, three clauses is a hard cap, and a fourth subject that applies is dropped silently behind the first three.

## Read

[Spec 33](../specs/33-home-sentence.md); [ADR 0013](0013-locale-catalogs-and-names.md); Gamma, Helm, Johnson and Vlissides, _Design Patterns_ (Chain of Responsibility); `Intl.ListFormat` (ECMA-402).
