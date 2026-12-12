# The on-screen keyboard

STATUS: SUPERSEDED IN PART (specs/SCREEN_STACK_PLAN.md, step 6): the stock
keyboard scene is gone. It typed into the form under it, and only the top
screen takes input until a screen can let input through. `type ⟨…⟩`, `press
the ⟨…⟩ key` and `takes the keyboard`, which it was built from, stand.

The Text Input is a field now (specs/FIELDS_PLAN.md) and it fills the way a
field fills — from what was typed — so an app needs something that types. That
is this plan, and it is the last item on the apps list (specs/APPS.md).

## Who it is actually for

TWO AUDIENCES, and the one that comes first is not the one the name suggests.

**A learner at a desk, building a phone app.** This is the common case and the
reason to have it at all: the progression is about apps, the window is phone
shaped, and a form with a keyboard under it is what an app looks like. Drawing
that keyboard is how a desktop shows the thing being built. The learner has a
real keyboard an inch from their hands and does not need this one — the SCREEN
needs it.

**A finger on a real phone**, where it is not a convenience but the only way in.
See below.

## Why a phone does not offer its own

The obvious objection is that a phone already has a keyboard, so drawing a
second one would present the interface twice. It would not, and the reason is
worth stating rather than assuming.

A mobile browser raises the software keyboard when an EDITABLE element takes
the focus — an `<input>`, a `<textarea>`, something `contenteditable`. The game
is none of those. It is a `div#game` with `tabIndex = 0` and `keydown`/`keyup`
listeners on it (`runtime/driver/PhaserBinding`), and a focusable div is not an
editable one. So tapping a Text Input focuses it in OUR world, no keyboard
comes up, `keydown` never fires, `addTyped` is never called, and the field
cannot be filled at all.

Nothing is presented twice, because there is nothing else to present. On a
phone this scene is the only way to type into a world.

## What it is

A SCENE OF BUTTONS. Every piece is already on the shelf: the Button knows it was
clicked, the Panel holds the rows together and is the thing that gets loaded
and unloaded, and a scene is how several actors are arranged. Nothing here wants
a new kind of actor, and a `Keyboard` actor would be the wrong shape anyway —
a keyboard is a layout, and a layout is a scene.

What the buttons DO is the whole question.

## The false start: reaching into the field

The obvious script for the `a` key is "put an `a` in the field". It is wrong
for one reason: it names the field. A keyboard written that way works for the
Text Input and for nothing else — not the Text Area, not a project's own
handler for `types ⟨character⟩`, not a form with three fields where the
keyboard has to find whichever one has the focus.

Everything that fills with text already listens to the same event. So the
keyboard should not talk to a field at all. It should TYPE, and let what is
listening hear it, exactly as it hears the player's real keyboard.

## Why that did not already work

`World.addTyped` exists — the driver calls it per keystroke — so `type ⟨"a"⟩`
looks like a one-line block over a method that is already there. It is not,
because of when a frame does things. From `World.tick`:

    scheduler.run(...)   // steps, and the Input rule's step is in `sense`
    events.flush(...)    // handlers, and a click handler is one of these
    this.typed = []      // what was typed is drained

A click handler runs AFTER the step that reads what was typed and BEFORE the
drain. A character added there is cleared at the end of the same tick without
ever having been read. The naive block would do nothing at all, silently,
which is the worst kind of nothing.

The same is true of the keys. `press the ⟨backspace⟩ key` from a handler would
have to change the pressed set, and the pressed set is replaced by the driver
before each tick.

## The answer: next frame

What the world types takes effect on the NEXT tick.

    private pendingTyped: string[] = [];   // filled by `type`
    private pendingKeys = new Set<string>(); // filled by `pressKey`

At the top of `tick`, before the steps, whatever is pending is folded into the
frame's input and cleared. The driver's path does not change: it still calls
`addTyped` and `setInput` between frames, and a frame with nothing pending
reads exactly what it read before.

Pending characters go in FRONT of the frame's own. An on-screen key was
pressed a frame ago and a real keystroke arrived since, so that is the order
they happened in.

A pressed key is down for exactly one tick, which is what makes it a
keystroke: the frame it is folded in is a rising edge against the previous
frame's set, and the frame after — with nothing pending — is a falling edge.
The Input rule turns both into events without knowing either came from a
button.

ONE FRAME OF LAG IS THE HONEST ANSWER, not a compromise. A click IS a frame
late; the player pressed the button during the frame the handler runs in, and
the earliest moment anything could read the character is the next one. The
alternative — draining before the steps instead of after — would throw away
the characters the driver added between frames, which is everything the real
keyboard types.

## The second thing that did not work: the key took the focus

A Button takes the focus when it is clicked (`actors/button`, and it is right
to: a button somebody tabbed to and pressed should be the thing the ring is
around). Every key on this keyboard is a Button, so the first tap took the
keyboard away from the field it was meant to fill, and the field stopped
listening before the second letter.

The fix is not in the scene, because a scene that places a stock actor cannot edit
it. It is a switch on the trait: `takes the keyboard`, true for everybody,
turned off on each key placement. `take the focus` refuses an actor that has
it off, and the Tab route skips one — the same fact read twice. A control the
keyboard cannot come to is not somewhere Tab should stop, and a Tab that
stopped there would call `take the focus`, have it do nothing, and leave the
focus where it was: a hole in the route that swallows it.

Skipping the keys in the tab route is also the right answer on its own terms.
An on-screen keyboard is for a finger. Somebody with a keyboard has a keyboard,
and tabbing through forty keys to reach the next field is not an interface.

## What gets built

Engine:

- `World.type(characters)` — type as if the player had, read next frame.
- `World.pressKey(key)` — press and release, one frame, same terms.

Rule:

- `Tab Navigation`'s `takes the keyboard`, above.

Blocks, both in the World category, because the world is what carries the
keyboard and a project is what calls them:

- `type ⟨"a"⟩`
- `press the ⟨backspace⟩ key`

They are NOT in the Engine drawer. The Engine drawer is for a rule reaching
into the frame boundary (`for each key`, `is key down`); these are for a
project, and a button on a scene is the whole audience.

A stock scene, `scenes/keyboard.scene`: a Panel holding four rows of Buttons —
letters, digits, space, backspace and enter — each with a one-block script.
The letter keys `type`; backspace and enter `press the key`, because neither
makes a character and the field handles both as `presses ⟨key⟩`
(`actors/textInput`).

## What it does not do

NO SHIFT, no layout switching, no accents. A shift key is a mode, and a mode
is state the keyboard would have to carry and draw — every letter's caption
changes with it. It is a scene a project can edit, so a project that wants
uppercase can add a row; the stock one stays one screen of one alphabet.

NO AUTOMATIC PLACEMENT. It comes up at the bottom of the standard window and
holds on to the bottom edge (specs/ANCHORS_PLAN.md), so a taller window puts
it where a keyboard goes. Whether it is on screen at all is the project's:
`start scene ⟨scenes/keyboard⟩` when a field is focused, `unload` when it is not.

The field does not summon it, and that is the decision the two audiences make
necessary. An app being shown off on a desktop wants it up whenever a field is
focused, because that is what a phone looks like; a desktop game with one name
box wants it never, because there is a real keyboard right there. A field that
summoned a keyboard would be wrong for one of them and there would be no way
to say so. The project says.

## The alternative, deliberately not built

There IS a way to have the real keyboard, and it is what Flutter Web, Unity
WebGL and most canvas editors do: park a real hidden `<input>` over the canvas,
focus it inside the same gesture that focuses our field, and forward its
`input` events into `World.addTyped`. The engine would not change — characters
would arrive exactly where this scene's characters arrive.

It is a driver change with sharp edges, none of which are guesses about the
lab and all of which are facts about browsers: the focus has to move inside the
user gesture or iOS ignores it; the proxy cannot be `display:none` or
zero-sized, which suppresses the keyboard on some browsers; the OS keyboard
covers the bottom of the viewport, so the app has to be told the visible area
shrank (`visualViewport`) or the field being typed into is underneath it; and
IME and autocorrect arrive as composition events rather than as clean
characters. It is also browser-only to verify.

PUNTED, knowingly. The scene is enough to build apps with and is the right thing
on a desktop regardless.

THE REASON TO DO IT EVENTUALLY IS ACCESSIBILITY, and it is the honest weakness
of this scene: its keys are drawn on a canvas, and the lab's accessibility
surface is one `role="application"` and one `aria-label` on the whole game
element (`runtime/driver/PhaserBinding`). No actor is in the accessibility tree
— so these forty keys can be used by a finger and a mouse and by nobody using a
screen reader, switch access, dictation or an IME. A real `<input>` would be
usable by all of them, because it would be a real control rather than a
picture of one. `takes the keyboard` keeping the keys out of the tab route is
right, but it is not the whole story: there is no keyboard path to them at all,
which is tolerable only because anybody with a keyboard does not need them.

That is also the general shape of the lab's missing screen-reader story
(specs/UI_ACTORS.md), not a debt this scene invented.

## A held key composes; it is not missing

`press the ⟨…⟩ key` is one frame — a keystroke. The obvious worry is that this
cannot feed the other thing a scene of buttons wants to be: a touch D-pad, for a
platformer whose control scheme polls `key ⟨left arrow⟩ is down` every frame
(`rules/arrows`, `whileHeld`). A finger held on such a button would give one
press and one release, and the character would twitch.

IT IS NOT MISSING. The Gestures rule already carries the piece that was
wanted, and it is a state rather than an event: `being pressed` on
`Takes Gestures`, set true on the press and false on the release
(`rules/gestures`). A D-pad button is a per-frame step over it —

    every frame: if ⟨being pressed of this actor⟩, press the ⟨left arrow⟩ key

— and pressing every frame IS holding, because what is pending is merged at
the top of each tick. The edges come out exactly right rather than
approximately: the first frame the finger is down is a rising edge against an
empty previous set, every frame after has the key in both sets and so raises
nothing while `is key down` stays true, and the frame after the finger lifts
is the one falling edge. One `is pressed`, a held key, one `is released`.

So a touch D-pad is a stock actor and a scene, which is the same shape as this
keyboard — no new events, and no new blocks. It costs one frame of latency at
each end, which is the latency `type` has and for the same reason.

WHAT THIS RECORD IS FOR. It said the opposite first, and the correction came
from trying to build the example rather than reasoning about the primitive.
The general lesson is the one this lab keeps relearning: reach for an existing
binder, property or per-tick step before minting a block, and go and look at
what the consumer actually does — `whileHeld` polls, which is what made the
one-frame press look fatal, and `being pressed` persists, which is what made it
fine.

## What it found, in the end

Both of the engine changes came from a frame's ordering rather than from
anything about keyboards, and neither would have been guessed from the
outside. FIELDS_PLAN priced this as "a stock scene and an action, not an engine
change"; the scene was right and the price was not. That is the usual shape:
what a feature costs is decided by the seams it crosses, and the two it
crossed were the tick's order and the focus model.

## Obligations

- `STOCK_SCENES` entry, bringing `panel` and `button`.
- `takes the keyboard` on the Tab Navigation shelf row, with the rest of it.
- The two blocks registered, generated, and tested.
- `specs/UI_ACTORS.md` and `specs/APPS.md` record the keyboard as built.
