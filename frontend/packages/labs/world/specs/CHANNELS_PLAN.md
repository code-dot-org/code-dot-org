# Plan: channels, and switches worked by a key

BUILT, 2026-12-12, from a conversation with the user.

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
  from it to each placement on its channel it sends to or hears from.
  Lines for every channel at once would tangle a level with several.
- **Which way a channel carries is a trait's to say.** Sends on Its
  Channel and Listens on Its Channel, markers in the Channels rule with
  nothing to set, each requiring On a Channel: Is a Switch wears the
  first, Is a Switched Wall the second, Is a Teleport Pad both. The scene
  editor reads them from the traits a kind wears, so a new rule that
  uses a channel needs no list kept in the editor. A kind on a channel
  that wears neither is taken as both.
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

## What was built

BUILT, 2026-12-12. Where it differs from the proposal, the difference is
said in its step.

### 1. The channel trait

On a Channel (`engine/rules/channels`), a foundation rule in every world
as Boxed is, its `channel` property a color defaulting to Red
(`DEFAULT_CHANNEL`); beside it the two markers, Sends on Its Channel and
Listens on Its Channel. Its blocks are offered where any trait's property
is, and a rule script reads it through `scripts/rules/builtins.mjs`
(`OnAChannel`, `channel.of`).

### 2. Switches and Teleport on channels

- Is a Switch, Is a Switched Wall and Is a Teleport Pad require On a
  Channel and match by `channel`.
- Is a Switch has `is on`, read-only and set as it flips, and `worked by
a key`, a boolean rather than a choice: false is a plate, stepped on;
  true is a lever, which stepping on does nothing to.
- `flips`, the switch's own action, is the one way a switch flips: it
  turns `is on` over, opens each closed wall on the channel and closes
  each open one, and raises `is switched on` or `is switched off`.
  `is pressed` is gone; the two say more.
- `opens` and `closes`, the wall's actions, for a learner's own code;
  each does nothing when the wall is that way already, and raises the
  wall's event of the same words otherwise.
- Flips Switches reacts to `presses the action key` and flips each lever
  it is touching. It requires Uses the Action Key and Can Collide.
- The Switches rule now needs Input, which the stock rule's import
  brings with it.
- The fixtures, the lesson and the demos that set the old colors set
  `channel`; Jetpack's pads override it per placement
  (`onAChannel: {channel}`).

### 3. The starter card

- Abilities: Is a lever, Is a plate, Opens with a switch, Works levers,
  Is a teleport pad, Uses teleport pads. Is a lever and Is a plate are
  one trait with `worked by a key` set or not, so the card holds one of
  the two at a time. Opens with a switch brings Solid as well, and a
  handler in the actor's own code that draws it at a quarter opacity
  while it is open, as Jetpack's switched walls are.
- Simple blocks: `when ⟨Lever⟩ is switched on`, `… is switched off`,
  `⟨Door⟩ opens`, `⟨Door⟩ closes`.
- Stock Lever (its handle leaning left, and right once it is on, by two
  handlers in its own code) and Plate, with their pictures. Unlocked by
  the tile that unlocks Switches (`platformer/walls`) rather than by the
  keys and doors: a lever without the rule it needs is not a lever.
- Stock Teleport Pad (Is a Teleport Pad, a glowing pad picture), a
  template in New actor, unlocked by the tile that unlocks Teleport
  (`platformer/pads`). Two placed are a pair with nothing set. Its own
  code fades a traveler out as it `sends` and back in as it `receives`,
  each a tween on the traveler as long as its `travel seconds`, as
  Jetpack's pad does. Like the Lever's look and a switched wall's, these
  handlers are in the kind's file, which a starter level does not show:
  its code view is a placement's own.
- With a placement selected, its card shows `Channel ⟨Red ▾⟩` and the
  channel's swatch, for an actor that has a channel.
- A kind's abilities changed on its card make the scene editor ask the
  sandbox about the kind again (`forgetKind`), so a kind that gains a
  channel shows swatches under its placements at once.

### 4. The stage

- A swatch under each placement on a channel, in both labs: its color
  with its symbol inside, `SWATCH_PX` across at every zoom.
- Clicking one opens the palette (`ChannelMenu`) in both labs, and
  selects nothing. The full lab chooses any other color in the
  inspector, where On a Channel's `channel` is a color field.
- With a placement selected, a dashed line in the channel's color to
  each placement on the channel that listens to what it sends, or sends
  to what it hears, with an arrowhead where the line meets each end that
  listens: a lever's lines point at its walls, a wall's come from its
  levers, and a pad's point both ways to every other pad. Two levers, or
  two walls, have none (the user's call, 2026-12-12).

In the browser: the starter's Wall given Opens with a switch, a Lever
placed, a swatch under every wall and lines from the lever to each;
the lever's swatch set to Blue, its lines gone and the card saying Blue.

### 5. The action key

BUILT, 2026-12-12, at the user's asking. One key for doing something
where you stand, the game's and not an actor's, so that a rebinding is one
setting and the keys a game uses are found in one place.

- Input has a property of its own, `action key`, `e` by default: the
  game's, so its blocks name no actor. Words rather than a choice of
  keys, as the keyboard reports them (`down arrow`).
- Input's key step, as it raises `⟨key⟩ is pressed` and `presses ⟨key⟩`,
  raises `the action key is pressed` for the game and `presses the action
key` for each actor wearing Uses the Action Key, when the key is the
  action key. Screened as every key is: an actor a screen in front
  covers does not hear it. Uses the Action Key requires Takes Keyboard
  Input.
- Flips Switches answers it (above).
- Teleport has Uses Pads on the Action Key, which requires Uses Teleport
  Pads and Uses the Action Key and uses the pad it stands on when the key
  is pressed. Its own trait, because a traveler with no choice (`takes
any pad it touches`) also wears Uses Teleport Pads and must not go when
  the player presses the key. "Uses teleport pads" on the card elects it,
  and writes no down-arrow handler any more, so a top-down game keeps its
  down arrow for walking.
- Jetpack is unchanged: its Pilot binds the down arrow to `use the pad`
  in its own code, which a project is still free to do.

### 6. The jump key

BUILT, 2026-12-12, in the same vein. Input's `jump key`, `space` by
default, with `the jump key is pressed` and `the jump key is released`
for the game and, through Uses the Jump Key, `presses the jump key` and
`releases the jump key` for an actor; released as well as pressed, since
a jump or a jetpack's flight can be cut short. Jumping's new Jumps on the
Jump Key requires Jumps and Uses the Jump Key and makes its wearer jump
when the key is pressed. "Walks and jumps" elects it and writes no space
handler; the stock Platformer Player wears it the same way. A project
that wrote its own `presses ⟨space⟩` handler, as the default project and
Jetpack do, keeps it.

### 7. A pad is used from its center

BUILT, 2026-12-12, at the user's asking. A traveler leaves by a pad only
when it has reached the pad's center, whether it chose to (`use the pad`)
or was taken: the pad's middle within its own width, and within its own
height too unless it is moving neither up nor down. The exception is a
pad set into a floor, whose middle is below the feet of everything that
stands on it; a body standing there is still, and a body walking down
onto a pad in a game seen from above is not, and waits for the middle.
Before, a chooser could leave from a pad's edge, and one taken was
measured across only. The pads lesson starts its Hero over the near
pad's middle.

DEFERRED, the user's call: showing the action key and the jump key on a
starter card, and a binding per actor (a second player's).

## Accessibility

Noted in specs/ACCESSIBILITY.md: the swatch is not reachable by
keyboard, and the card's dropdown is its keyboard route; the menu's
items are radio items named for the channels; the lines are a picture of
what the swatches say, and have no text of their own.

## Deferred

- **Seeing a channel in play.** The editor's swatches and lines are gone
  when the game runs. The stock Lever, Plate, Door and Pad would draw
  their channel (a gem or frame in its color and symbol), as Jetpack's
  pad draws from its color.
- **Swatches for other color properties**, such as a bar's.
