# The gamepad

BUILT, 2026-12-12, from a conversation with the user.

Under the preview, a game that reads the arrows or the game's named keys
gets a gamepad laid out like a Game Boy's face: a cross on one side, two
round buttons on the other. A press holds a key in the game exactly as the
keyboard does, so every rule, handler and check answers it unchanged.

## What it shows

`gamepadLayout` reads the project:

- **The D-pad** when anything reads an arrow: Moves Across lights left
  and right, Moves Down lights up and down, and an arrow named in a key
  field outside a rule (a handler's filter, `key … is down`) lights that
  one. A rule's own source is not read: a rule reads keys for whoever
  wears its traits, which the traits already say. The cross is drawn
  whole; an arrow nothing reads is disabled and dimmed.
- **A, Jump**, when anything wears Uses the Jump Key, or the game handles
  `the jump key is pressed`.
- **B, Action**, when anything wears Uses the Action Key, or the game
  handles `the action key is pressed`.
- Each button holds the key the game binds: Input's `jump key` and
  `action key` as the Main Screen sets them, else `space` and `e`. Its
  caption says the key ("Jump · Space"), so the pad teaches the keyboard.
- Nothing at all for a game that reads none of them.

Traits are read with what they require, so an actor wearing Jumps on the
Jump Key counts as using the jump key.

## How a press reaches the game

The game runs in the sandbox's frame. A button posts `padKey` with the key
and whether it is down (`ToPreviewMessage.PAD_KEY`); the frame hands it to
the binding (`PhaserBinding.padKey`), which keeps the pad's keys in a set
apart from the keyboard's and gives the world both each frame. Apart,
because pressing a pad button blurs the game, and a blur lets go of what
the keyboard holds.

A button holds its key while a pointer holds it, keeping the pointer so a
finger sliding off still lets go, or while Enter or Space is held on it.
It takes no focus from a pointer, so the keyboard stays on the game. The
D-pad and a button can be held at once.

## Sides

A swap button between the two sides mirrors them for a left-handed
player; A stays at the outer edge. The choice is the viewer's, kept in
this browser (`localStorage`), and the pad works without it.

## Accessibility

Noted in specs/ACCESSIBILITY.md.

## Deferred

- A button for any other key a game reads (a handler on `x`): the pad
  shows only the arrows and the named keys.
- Showing the bound keys on a starter card (CHANNELS_PLAN.md, steps 5
  and 6).
