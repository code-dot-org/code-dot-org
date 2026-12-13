# A kind waiting on another

BUILT, 2026-12-12, from a conversation with the user.

A teleport pad nothing can use is no use. Some traits are only of use
when some OTHER kind wears a trait of its own; the rule says so, and the
editor asks about it.

## The hint

A trait in a rule script may say what it expects of another actor:

    pad.expects(rule.traitRef('Uses Teleport Pads'));

It is stored as `expects` on the trait's data, as `Rule#Trait`, and
read into its metadata. It is a hint: nothing fails, compiles
differently or is refused for want of it.

Stock traits that expect:

| Trait              | Expects another actor that wears |
| ------------------ | -------------------------------- |
| Is a Teleport Pad  | Uses Teleport Pads               |
| Collects           | Can Be Collected                 |
| Can Be Collected   | Collects                         |
| Can Be Stomped     | Stomps                           |
| Can Be Climbed     | Climbs                           |
| Can Be Carried     | Carries                          |
| Is a Switched Wall | Is a Switch                      |
| Stomps             | Can Be Stomped                   |
| Climbs             | Can Be Climbed                   |
| Flips Switches     | Is a Switch                      |
| Uses Teleport Pads | Is a Teleport Pad                |
| Has Health         | Deals Damage                     |

## How it is asked

A hint says what the other actor does for this one, and the editor asks
in those words:

    collectible.expects(rule.traitRef('Collects'), 'can collect this item');
    climbs.expects(rule.traitRef('Can Be Climbed'), 'can be climbed', 'What');

The phrase makes the question ("Who can collect this item?"), the mark
and the card's note ("Nothing can collect this item yet"), the card's
button ("Choose who", or "Choose what" for a hint that asks What) and
the offer to make one ("Make a new actor that can collect this item").
Stored beside `expects` as `expectsAsked`, by the expected trait.

A hint with no phrase is asked by its trait's name with a few leading
words swapped ("Uses Teleport Pads" is "can use teleport pads"), and by
What (`blockly/expectations.asAbility`). Every stock hint has a phrase,
which a test holds it to.

Is a Switch expects nothing: a plate answers anything that moves, and
which it is lives in a setting a hint cannot read.

## Unmet

A hint is unmet when a kind wears a trait that expects another, and no
OTHER kind wears it; the kind itself does not count. What a kind wears
is what `blockly/kindTraits` works out: its file's traits, what those
require, and what it acts like. Counted over the kinds the project has,
placed or not (`blockly/expectations`).

## Ready-made

The question also offers each stock game actor that wears the expected
trait as it comes, as "Add a Ladder": pressing one imports it, which
meets the hint, and leaves it in hand to be put down. By the traits the
stock file lists, not what those require
(`actors/enhance/giveExpected.stockActorsWearing`). Left out where the
project has that actor already, where New actor is withheld, and where a
lesson has not unlocked it.

## What the learner sees

- **A mark** on the kind's tile in the Actor Palette, in both labs: a
  dark warning sign on amber, its own button, named "Pad: Nothing can
  use teleport pads yet".
- **A note** on the kind's starter card, saying the same, with a Choose
  who button.
- **The question**, from either: "What can use teleport pads? Before
  you can fully use Pad, it needs to know what can interact with it.
  Which actor can use teleport pads?" The game's other actors are
  offered as tiles; Give it that, Not now, and Make a new actor that can
  use teleport pads, unless a lesson withholds new actors.
- **Asked at once** in a starter level, after an ability is given on a
  card or an actor is made from New actor, when that leaves a hint unmet
  that was not before. One question for one change; anything else unmet
  is left to its mark. The full lab does not ask; its marks stay.

## Giving it

The chosen kind is given the ability that gives the trait, where one
does: of the abilities that ask nothing and are offered to it, the
starter card's first, then the one that brings the fewest other traits
(`actors/enhance/giveExpected`). Otherwise the bare trait, its rule
imported. A kind made from the question is given it once its file is
written.

## Not done

- No way to silence a mark for good; it goes when the hint is met.
- The Rule Editor cannot yet say what a trait expects.
- A trait renamed in the Rule Editor does not rename the hints naming
  it.
- Unmet is judged by kinds, not placements: a pad with a Hero kind that
  is never placed has its hint met.
