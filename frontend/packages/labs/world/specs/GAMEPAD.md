# The gamepad

BUILT, 2026-12-12, from a conversation with the user.

Under the preview, a game that reads the arrows or the game's named keys
gets a gamepad laid out like a Game Boy's face: a cross or a joystick on
one side, two round buttons on the other. A press holds a key in the game exactly as the
keyboard does, so every rule, handler and check answers it unchanged.

## What it shows

`gamepadLayout` reads the project:

- **The D-pad** when anything reads an arrow: Moves Across lights left
  and right, Moves Down lights up and down, and an arrow named in a key
  field outside a rule (a handler's filter, `key … is down`) lights that
  one. A rule's own source is not read: a rule reads keys for whoever
  wears its traits, which the traits already say. The cross is drawn
  whole; an arrow nothing reads is disabled and dimmed.
- **Jump**, the higher of the two, when anything wears Uses the Jump Key,
  or the game handles `the jump key is pressed`.
- **Action**, the lower, when anything wears Uses the Action Key, or the
  game handles `the action key is pressed`.
- The two are told apart by a colored shape, not a letter: Jump a green
  triangle, pointing the way a jump goes, and Action an orange circle. A
  letter would read as a key, and a button called B bound to E says two
  things (the user's call, 2026-12-12). The colors are Okabe and Ito's.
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

## The joystick

For a touch screen, a joystick in place of the D-pad: a well with a knob
that follows a finger dragged within it. The arrow whose quarter of the
circle the knob is in is held, one at a time; nothing in its middle, and
nothing for a drag toward an arrow the game does not read, so a
platformer's stick dragged up and left holds left and dragged straight up
holds nothing (`stickDirection`). Let go, and it springs back.

## Layouts

The gamepad button in the preview's header opens a menu of five, each
drawn as a small picture of where its parts sit: the D-pad on the left
or the right, the joystick on the left or the right, and hidden. The
buttons take the side the arrows do not, Jump at the outer edge. The
choice is the viewer's, kept in this browser (`localStorage`), and the
pad works without it. The button shows only for a game the pad has
something for.

## The body

BUILT, December 2026. Where the pane is 400 pixels across or more the pad
is a controller: a rounded body up to 440 pixels wide, centered under the
game, with a lower edge and a shadow that give it thickness, and the cross
and each button set in a shallow well. In a narrower pane it is a flat
strip across the pane, as it was. The controls are the same size in both.
The body costs about 45 pixels more height than the strip.

The shell is light gray in the light theme and charcoal in the dark one,
where the cross and the buttons are lighter than the shell so that they
still read as raised. The buttons' shapes keep their colors in both.

OPEN: the body is not given up when the pane is short, only when it is
narrow.

## Fullscreen

BUILT, December 2026. In fullscreen the pad is never wider than the game's
picture, and sits centered under it. The picture's width is the lesser of
the frame's width and the frame's height times the picture's shape. The
game says its shape, width over height, when it begins and as it changes
(the `view_shape` message), since only the running game knows it.

## Accessibility

Noted in specs/ACCESSIBILITY.md.

## Deferred

- A button for any other key a game reads (a handler on `x`): the pad
  shows only the arrows and the named keys.
- Showing the bound keys on a starter card (CHANNELS_PLAN.md, steps 5
  and 6).
