# Plan: channels, and switches worked by a key

PROPOSED, 2026-12-12, from a conversation with the user.

A channel is a color that links actors. A lever and the doors it works,
or the pads of one teleport network, share a channel and nothing else:
no actor names another, and none knows how many others there are. The
scene editor draws a channel as a swatch under each actor that has one,
and as lines between the actors that share it.

A channel is the one value the simple lab keeps per placement. Every
other value on a starter card is the kind's. A channel has to be per
placement, since two levers of one kind on two channels are the point,
and a color is the one per-placement value that is easy to set and to
read on the stage.

## What exists

- Teleport pairs pads by `pad color` (`scripts/rules/teleport.mjs`):
  `use the pad` sends a traveler to any other pad of the same color.
- Switches pairs plates and walls by `switch color` and `wall color`
  (`scripts/rules/switches.mjs`). A plate flips each wall of its color
  when something that moves arrives on it; an open wall is one with
  `passes through things` set.
- Each color is an ordinary property, overridden per placement under its
  trait's slugged id (`Is_a_Teleport_Pad: {pad_color}`). Nothing checks
  the key; a wrong one falls through and the default stands.
- The scene inspector shows a placement's color property as a
  `ColorField`. Nothing draws one on the stage, and the starter card shows
  none.
- The stage draws a line from the selected placement to each placement it
  names by an actor-typed property (`sceneModel.linksFrom`, `strokeLink`).
- Input's `presses ⟨key⟩` is an actor event, so a trait reaction
  (RULE_EDITOR_PLAN.md, "Reactions") hears it on its wearer.

## Decisions

- **One trait holds the channel.** On a Channel, an engine trait beside
  Positional and Appearance, with one color property, `channel`. In the
  engine so the scene editor finds it by a fixed id, rather than by a
  property's name, which fails silently when it is wrong.
- **Switches and Teleport use it, and lose their own colors.** Is a
  Switch, Is a Switched Wall and Is a Teleport Pad each require On a
  Channel and compare `channel`. `switch color`, `wall color` and `pad
color` go. Nothing has shipped, so nothing is migrated.
- **One default channel.** A new lever and a new door share it, so the
  first pair works with nothing set. A channel is chosen only for a
  second pair.
- **Only the channel gets a swatch.** Other color properties (a bar's
  color, a label's text color) are paint, not links, and stay as they
  are.
- **Lines are the selection's.** With a placement selected, a line runs
  from it to every other placement on its channel, whatever their kind:
  lever to door and pad to pad are both the link. Lines for every channel
  at once would tangle a level with several.
- **The action key is E**, free in both control schemes: the platformer
  jumps on space, and both move on the arrows.

## The palette

The simple lab chooses a channel from a short palette, each entry a
color, a symbol drawn inside the swatch, and a name said aloud. Color is
never the only cue (WCAG 1.4.1): the symbol tells two channels apart for
anyone who cannot tell the colors apart, and the name is what a screen
reader says. The colors are from the Okabe and Ito palette, chosen to
stay distinct under the common color-vision deficiencies.

| Name   | Color     | Symbol   |
| ------ | --------- | -------- |
| Red    | `#D55E00` | triangle |
| Blue   | `#0072B2` | circle   |
| Yellow | `#F0E442` | star     |
| Green  | `#009E73` | square   |
| Sky    | `#56B4E9` | diamond  |
| Pink   | `#CC79A7` | heart    |

Red is the default. The full lab chooses any color, through the usual
picker; a color in the palette still draws its symbol and says its name,
and one outside it draws none and is said by its hex.

## What is being built

### 1. The channel trait

On a Channel (`engine/rules`), its `channel` property a color defaulting
to Red. Its block (`channel of ⟨actor⟩`, `set channel of …`) is offered
where any trait's property is.

### 2. Switches and Teleport on channels

- Is a Switch, Is a Switched Wall and Is a Teleport Pad require On a
  Channel and match by `channel`.
- Is a Switch gains `is on`, set as it flips, and `flipped by`: stepping
  on it (the plate, as now) or the action key.
- Events `is switched on` and `is switched off` on the switch, kept
  beside `is pressed`; `opens` and `closes` on the wall, as now.
- Actions `open ⟨wall⟩` and `close ⟨wall⟩`, for a learner's own code.
- Flips Switches, a trait for whoever works a lever: a reaction to
  `presses ⟨key⟩` that flips each switch it is touching that is flipped
  by the key. Its key is a property, E by default. It requires Takes
  Keyboard Input, without which `presses` is never raised for its wearer.
- The fixtures, lessons and demos that set the old colors set `channel`.

### 3. The starter card

- Abilities: Is a lever (Is a Switch, flipped by the key), Is a plate (Is
  a Switch, stepped on), Opens with a switch (Is a Switched Wall), Works
  levers (Flips Switches), Is a teleport pad, Uses teleport pads.
- Simple blocks: `when ⟨Lever⟩ is switched on`, `… is switched off`,
  `open ⟨Door⟩`, `close ⟨Door⟩`.
- Stock Lever and Plate, unlocked with the keys and doors.
- With a placement selected, its card adds `Channel: ⟨Red ▾⟩` for an actor
  that has a channel: the keyboard's way to the swatch, its items the
  palette's names. With a kind in hand and no placement, the line is not
  shown.

### 4. The stage

- A swatch under each placement on a channel, in both labs: its color and
  symbol, named by the channel ("Channel: Red") for a pointer's tooltip.
  Clicking it opens the palette in the simple lab, the picker in the full.
- With a placement selected, a line in the channel's color to every other
  placement on the channel, drawn as `strokeLink` draws a reference.

## Accessibility

To go in specs/ACCESSIBILITY.md as each step is built: the swatch is not
reachable by keyboard, and the card's dropdown is its keyboard route; the
dropdown's items are the channels' names; the lines are a picture of what
the dropdowns already say, and have no text of their own.

## Deferred

- **Seeing a channel in play.** The editor's swatches and lines are gone
  when the game runs. The stock Lever, Plate, Door and Pad would draw
  their channel (a gem or frame in its color and symbol), as Jetpack's
  pad draws from its color.
- **Swatches for other color properties**, such as a bar's.
