# How does it work?

A learner in the simple lab may open, read-only, the rule behind an ability
on a card or a block in the game's code. Nothing they see can be changed, so
a stock rule held by reference stays a reference.

## Where it opens

- **An ability on a card.** Each held ability, on an actor's card, the game's
  and the camera's, has a book button, "How does ⟨sentence⟩ work?". It opens
  on the trait the ability gives: the traits the actor wears with the
  ability, less those it wears without it (`rules/explain`,
  `explainAbility`). Of several, the one named like the ability; else one no
  other of them requires. The game's abilities give rules, not traits, and
  open on a rule: one that goes when the ability is taken off; else the one
  the ability brings to a copy of the game with no rules, the rule none of
  the others it brings uses; else a rule whose blocks or settings it wrote
  into the game; else the trait of an actor it added, such as a HUD bag. An
  ability with nothing to show has no button.
- **A block in the code.** A block a rule declares has "How does this work?"
  on its right-click menu (`rules/explainBlockMenu`). An event or a block
  opens on its own page; a property on the trait that owns it, or the rule.
  The block's type names its rule and member (`MEMBER_TYPE`); the member's
  page is found by its words, which name its export. A block the language
  gives, `if` or `repeat`, has no item. While such a block is selected in
  the game's code, a button beside its first row says the same
  (`rules/ExplainBlockButton`); where the workspace has no room for its
  words it is the book alone, and where it has room for neither it sits
  above the block. It is drawn on the page, not on the block, so selecting
  a block does not redraw it wider. It goes while the block is dragged and
  while the dialog is open.

## What it shows

The Rule Editor (`rules/editor/RuleEditor`), read-only, in a dialog
(`rules/HowItWorksDialog`) that keeps its own trail. Back steps out: a member
to its trait, a trait to the rule. The rule's heading, which switches mode or
rule, is not drawn, nor its code button (`RuleHeadingShown`). Nor is the
side panel: each view says its properties where it says the rest
(`PropertyNotes`). A rule's page lists its traits, each a link with what it
is for, then its properties of the world; a trait's page opens with "Part of
the ⟨rule⟩ rule", a link back, then the properties it adds to the actor, those
only its rule sets under a heading of their own. A section with
nothing in it is left out. A trait's purpose is prose, as the rule's is, and
what takes it is not said. The traits it needs and the rules a rule uses are
links: one of this rule opens here, another rule's in that rule
(`RuleTraitOpener`); the editor, without the dialog, opens that rule's file.
Each block and step has Open, where the editor has Edit; an event's picture
says all there is. Its page, from a block in the code, shows how it is raised,
without the designer; a block's
has no Edit design; a step's says when it runs in a sentence, under the
heading that names it.

## Open

- The view speaks the full lab's words: trait, step, reaction. Whether the
  simple lab wants plainer headings is to be judged in use.
- No way to make a copy of a rule one's own; that stays the full lab's.
