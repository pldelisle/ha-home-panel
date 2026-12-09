# 0076: On a tablet, Home's sentence is the smart stack's leading tiles

Status: accepted (2026-12-09)

## Context

Under glass on a tablet, Home's sentence (spec 33, ADR 0058) sat as a line at the head of the smart stack's box, over the turning card: "All good. Car at 91%, doors closed, 14 lights on." The owner asked for each part of it as a tile of its own inside the stack instead of one sentence above the card.

## Decision

- **The sentence is cut at its seams into tiles** (`homeTiles`, `src/features/live/tiles.ts`): a **Status** tile that says the sentence's lead (`sentenceLead`, so the two never disagree), then one tile per subject the house has, in the clauses' order: a Hilo challenge in its reduction, the **Car** (its charge as a figure, "Charging" or when it reaches its limit), the **Doors** ("All closed", or how many are open) and the **Lights** (how many are on, or "All off"). Every subject that applies has its tile: the sentence's three-clause cap is a sentence's, not the stack's. The bare-house rule stays: nothing wrong and fewer than two subjects make no tiles.
- **The tiles are stack cards that take their turn.** A tile is not a filler and has no tone, except the Status tile while something needs attention, which is amber: it goes first and never pins (a red card still pins, as a door open five minutes does). A tap opens the Status checks, the car's sheet, Security or Lights.
- **The shell mediates.** The live and stack features never import each other (`features-not-each-other`), so `<hp-home-stack>` (`src/shell/home-stack.ts`) reads the tiles through the live feature's `LiveReading`, turns each into a `StackCard` (`tileCard`) and hands them to `<hp-smart-stack>` as `lead`, before the rules' own cards. The stack adds them only where it is on (`idle_stack.enabled`).
- **A statement is said large.** A new body part, `say`, draws "All good." and "All closed" a size short of a figure.
- **Only under glass on a tablet.** With glass off (Material too) the greeting says the sentence, as before; the phone keeps it in its Who's home card; the idle clock's stack gets no tiles. `home_sentence: false` turns the tiles off with the sentence.

Pattern: Chain of Responsibility in its collecting form (Gamma et al.) for the tiles, as for the clauses; Mediator (Gamma et al.) in the shell between the two features.

## Consequences

- The stack on Home turns through more cards: the four tiles and the speaker take a hundred seconds at twenty each. The stack's fillers (Energy today, the network updates) no longer show on a tablet's Home while the tiles apply, since a filler shows only when nothing else does; they still show beside the idle clock.
- At night the Car tile and the stack's overnight-charge card can both take a turn: one says the charge in a word, the other the ring with its power, range and limit.
- The Status tile opens the Status checks popup; the shell's tap-outside rule leaves the popup open for the tap that asked for it.

Rejected:

- **All the tiles side by side in the stack's box, with the turning card under them**: the box is a column of the grid wide; four tiles would not fit their words.
- **The tiles as fillers**: a speaker playing would hide them all day.
