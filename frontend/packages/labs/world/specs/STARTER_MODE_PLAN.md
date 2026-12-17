# Plan: a starter mode, the whole project behind a narrower way in

STATUS: PROPOSED, with the **place** tier, the card's Can list, the game's
card and one project written for the mode BUILT (see Build order, "The
game's card" and "Collector, and what it found"). The rest is not built. This says what a mode for younger
learners would offer, what it would write, and what the lab lacks to build
it. What was asked and answered is under Decided; what is still to be
answered is under Open.

Not SIMPLE_INTERFACE.md, which is the shell every learner has now. This is
a second, smaller way in to the same project.

## The problem

The lab's smallest lesson still opens an editor with a scene, a palette, an
inspector, an Actor Editor of several pages and a toolbox of drawers. The
progression (PROGRESSION.md) answers "which of these thirty rules" by
handing them over one at a time. It does not make the editor itself
smaller: a learner on their first tile sees the same chrome as one on their
sixtieth.

The mode is for third grade, readers of about eight to ten. Sprite Lab and
Sprite Lab 2 are what that learner is given today. Both are one screen, a handful of verbs and a handful of events. A
learner who outgrows them starts World Lab from nothing, and nothing they
made comes with them.

The proposal is the reverse of a separate lab: **the starter mode writes an
ordinary World Lab project.** Every tick and every block lands in the file
the full editor would have put it in. Leaving the mode is a setting, not a
conversion, and the project opens in the full editor as it is.

## What the two Sprite Labs offer

Read from `apps/src/p5lab/spritelab` and its `lab2`.

| Offered                      | Sprite Lab                                | Sprite Lab 2                                    | World Lab's own                                |
| ---------------------------- | ----------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| A place to put things        | a location picker on a block              | a World tab: a grid of cells                    | the scene editor                               |
| A thing                      | a sprite with a costume                   | an image, a character or an object              | an actor and its placements                    |
| Doing something always       | behaviors: wandering, patrolling, chasing | player actions, platform physics                | traits, ticked in Enhance (ENHANCEMENTS.md)    |
| Doing something when         | when clicked, when touching, when key     | the same, per scene                             | event pages in the Actor Editor                |
| Several screens              | a title screen block                      | scenes                                          | scenes and Screens                             |
| Pictures                     | a costume library and a paint tool        | generated and painted images                    | the appearance shelf, the image editor         |
| How much of it a level shows | one toolbox per level                     | level kinds: code, world, play, image, freeplay | `levelData` flags, the shelf gate, App Builder |

Two things in that table carry the design.

**Sprite Lab's behaviors are World Lab's enhancements.** "Wandering" is a
named thing a sprite is given, with no code shown. `Enhance ⟨actor⟩…` is the
same offer: `Moves in all four directions`, `Walks a beat`, `Chases
somebody`, each a tick that elects traits and brings the rules they need.

**Sprite Lab 2's level kinds are the right grain.** A level there is about
placing, or about code, or about playing, and shows only that. World Lab
has the pieces (`worldView`, `hiddenToolboxCategories`, `gateShelf`,
`mode: 'app'`) and no single setting that says "this level is for a younger
learner".

## The bargain

The same one App Builder makes (`appBuilder.ts`, APPS.md), and for the same
reasons.

- **Offers, not files.** The mode narrows what the editor offers. It never
  refuses a file. A project holding a layer, a camera or a rule the mode
  does not offer loads, draws and runs.
- **Left out, not withheld.** A control the mode does not offer is absent,
  not disabled. There is no lesson behind it to point at.
- **Allowlists.** A verb, an event or a block is in the mode because a list
  names it. Something added to the stock library tomorrow stays out until
  somebody decides it belongs.
- **One format.** No file kind, block or property exists only for the mode.
  If the mode needs a thing the full lab lacks, the full lab gains it.

## The interface

Three surfaces, one visible at a time on a small screen and side by side on
a wide one.

### Stage

The scene editor, on one scene at a time, each the size of the window.

Kept: the palette of the project's actors as pictures; click to pick one up
and click to put it down; drag to move; an eraser; undo and redo; the
keyboard cursor that places a cell at a time; a strip of the project's
scenes.

Left out: the breadcrumb and switcher, layers, cameras, the layer view
toggle, docking, the scene's size fields, the inspector's trait fields, the
World page, placement scripts, and the resize and turn grips.

**A placed actor is changed by choices, not handles.** Selecting one on the
stage shows a bar along the stage's foot in place of the inspector and the
grips:

| Choice | Offers             | Writes                               |
| ------ | ------------------ | ------------------------------------ |
| Size   | small, medium, big | the placement's scale                |
| Facing | left, right        | the placement's scale, mirrored in x |
| Turned | four quarter turns | the placement's rotation             |
| Front  | in front, behind   | the placement's order in the scene   |

A grip is a small target that a drag meant as a move hits by accident, and
a free resize produces sizes no two actors share. Three sizes line up with
each other and with the grid. Each choice writes the property the full
inspector shows, at a value the full inspector could have typed.

A placement holding a value no choice names (a scale of 1.3, a turn of 20
degrees) shows that choice with nothing picked. Picking one replaces the
value.

### Scenes

A scene is a scene. The strip under the stage shows a picture of each, in
order, with a button to add one. Picking a scene edits it.

Scenes are why a story or a game of several levels is possible at this age
without a variable: the next thing that happens is the next scene. The
strip is the switcher's job done with pictures and no menu, so the Stage
still has no breadcrumb.

Left out: a scene's size, which is the window's; Screens, of which a
starter project has the one; scenes loaded into Viewports.

### Card

What replaces the Actor Editor: one card for the actor in hand, opened by
picking it in the palette. Three parts, in this order.

1. **Looks like.** Its picture. Choose from the shelf, or paint one.
2. **Can.** The verbs it has, as a checklist of sentences (the Enhance
   checklist, narrowed). A verb with a number says it in words: a speed is
   slow, medium or fast.
3. **When.** A short list of events. Each opens a small stack of blocks.

A new actor is the first two parts asked in order, which is the Actor
Creator (ACTOR_CREATION_WIZARD.md) with its first and last steps taken
out.

### Play

The preview at full size, with Restart. On a touch screen, the on-screen
arrows and a button, since the verbs offered are driven by keys.

## What is offered

Suggestions. Each list is short on purpose; the ceiling is "what fits on
one card without scrolling".

### Verbs

From the enhancement shelf (`actors/enhance/enhancements.ts`), by group.

| Sentence on the card      | Enhancement                     |
| ------------------------- | ------------------------------- |
| Moves with the arrow keys | `topDownControlsEnhancement`    |
| Walks and jumps           | `platformerControlsEnhancement` |
| Falls                     | `fallsEnhancement`              |
| Is a floor                | `holdsThingsUpEnhancement`      |
| Is solid                  | `isSolidEnhancement`            |
| Collects things           | `collectsEnhancement`           |
| Walks back and forth      | `patrolsEnhancement`            |
| Chases ⟨somebody⟩         | `chasesEnhancement`             |
| Has health                | `healthEnhancement`             |
| Hurts what it touches     | `dealsDamageEnhancement`        |
| Disappears after a while  | `expiresEnhancement`            |
| Shoots                    | `shootsEnhancement`             |
| Has a score               | `hudScoreEnhancement`           |

Not offered: surfaces, conveyors, carrying, teleport pads, switches,
jetpack, driving, wrapping, camera follow. Each is one lesson's worth of
idea and none is a first game.

The sentences are the mode's own words over the same enhancement. Whether
the full lab should take the shorter sentences too is under Open.

### Events

| On the card                | What it is                                           |
| -------------------------- | ---------------------------------------------------- |
| When the game starts       | the actor's `is created`                             |
| When clicked               | Mouse, `is clicked with ⟨button⟩`, the button hidden |
| When ⟨key⟩ is pressed      | Input, `presses ⟨key⟩`                               |
| When it touches ⟨kind⟩     | Collisions, its starts-touching event                |
| When it collects something | Collection, its collects event                       |
| When it is collected       | Collection, `is collected by`, on the thing taken    |
| Every ⟨n⟩ seconds          | Time, `timer fires`, with the timer set for them     |
| When it runs out of health | Health, `runs out of health`                         |

Adding an event elects the trait that raises it and brings its rule, as
Enhance does. A learner never sees `use trait`.

Not offered: `frame ends`, own-property changes, `stops touching`, key
repeats and releases, the pointer moving, gestures.

### Blocks under an event

About twenty, in one flat list with no drawers.

- Move: move ⟨steps⟩ ⟨direction⟩, go to ⟨place on the stage⟩, turn.
- Look: set picture, play animation, show, hide, set size.
- Say: show words over the actor for a moment (the Speech rule's block).
- Sound: play sound (`world_play_sound`).
- Things: remove this actor; `create ⟨kind⟩ ⟨created actor⟩ do …`
  (BUILT). The new actor is placed at the middle of the scene. Its chip
  is a variable of its own, so `subject actor` keeps meaning the event's
  actor inside the body, and two create blocks name two actors. Pressing
  the chip takes out a getter for it, as a hat's value chips do.
- Places (BUILT): `move ⟨actor⟩ to ⟨place⟩`, offered with `location of
⟨object actor⟩` in its socket as a real block, so a created actor can
  be dropped inside it; `location of ⟨actor⟩` on its own. A rule block
  that gives a place is offered in Do, beside them, not in Ask: Grid's
  `the square above / below / left of / right of ⟨place⟩`, one square of
  the scene editor's grid (32 pixels), since no mover is there to ask.
- Score: add ⟨n⟩ to the score.
- Game: `start the next scene`, `start scene ⟨scene⟩`, `restart the current scene`
  (built; a scene is a scene, and the blocks say scene as the full lab's do).
- Waiting: wait ⟨n⟩ seconds (missing; see below).

No expressions beyond a number, a dropdown, a place and the actor a
create block names. No other variables. `if` and `repeat` are in, by the user's word
(2026-12-10), and are to be unlocked by the lessons that teach them.

### Pictures and sound

The appearance shelf and the image editor as they are, the editor with its
simple colors (`simpleColors`). Generated pictures only where
IMAGE_GENERATION.md is built; it is not.

## Tiers

A level picks one. Each is the one before it with more offered.

| Tier       | Offers                                           | Like                       |
| ---------- | ------------------------------------------------ | -------------------------- |
| **place**  | Stage and Play. The card shows the picture only. | a Sprite Lab 2 world level |
| **verbs**  | The card's Can list.                             | Sprite Lab's behaviors     |
| **events** | The card's When list and its blocks.             | Sprite Lab                 |
| **full**   | The lab as it is, gated or not.                  |                            |

Open: a fifth tier between events and full, adding `if`, `repeat`, random
numbers and one number of the actor's own. Recommended, since the jump
from events to the full toolbox is the largest of the four.

## What each gesture writes

Nothing here is a new write path.

| In the mode                   | In the project                                                    |
| ----------------------------- | ----------------------------------------------------------------- |
| Put an actor on the stage     | a placement in `main.scene`                                       |
| Make a new actor              | an `.actor` file, as the Actor Creator writes it                  |
| Choose a picture              | the actor's Main look                                             |
| Tick a verb                   | the enhancement's patch: traits on the actor, rule files imported |
| Add an event                  | a handler in the actor's document, and the trait that raises it   |
| Add a block under it          | that handler's blocks                                             |
| Add a scene                   | a `.scene` file                                                   |
| Pick a size, a facing, a turn | the placement's scale or rotation                                 |
| "Go to the next scene"        | the block that loads the next scene, in the scenes' order         |

So a starter project opened in the full editor shows a Main Screen, a
Viewport, a scene, actors with traits and handlers, and the rules they use.
It reads as a small project made the long way.

## What the mode cannot show

A project made in the full editor may hold what the card has no row for: a
trait no listed verb elects, a handler of an event not listed, a block not
in the twenty.

- A trait or handler the card does not list is kept and runs. The card
  says "and N more things" under the list, which opens nothing in this
  mode.
- A block not offered still renders in a stack, and can be moved and
  deleted. That is how the toolbox gate behaves now.
- A verb is shown ticked only where everything its enhancement writes is
  present. Half of one is "more things", not a tick.

## The progression

The mode has a progression of its own: a second catalogue beside the
World Lab one (`progression/catalogues`, `levelData.catalogue`), with its
own tiles and its own record of what a learner has finished. It is not the
older tree with tiles taken out. The older tree hands over rules to a
learner who can read a trait; this one hands over rows of the card to a
learner who cannot yet.

### One game, built a lesson at a time

A path is a sequence of guided lessons that build one game. The learner's
project is carried from lesson to lesson. Each lesson asks for one more
thing in it and grants what that thing needed: a verb for the Can list, an
event for the When list, a block, a choice on the stage, the scene strip.

So the unlock is real in the sense PROGRESSION.md requires, and it is felt
at once: the card has a row it did not have, and the game on screen does
something it did not do.

This is a different shape from the older tree, where a lesson is its own
small project and the reward goes on a shelf for later. At this age a
finished game is the reason to do the next lesson, and a shelf is not.

### Several game types, several paths

The catalogue holds a few paths, each a kind of game. A learner picks one
and may come back for another. Suggested first three, chosen to share as
little of their middle as possible:

| Path          | The game                                              | Leans on                                     |
| ------------- | ----------------------------------------------------- | -------------------------------------------- |
| **Collector** | walk a room from above, gather things, avoid a chaser | arrow movement, Collects, Chases, score      |
| **Jumper**    | a side view, platforms, a goal at the far end         | Walks and jumps, Falls, solid ground, scenes |
| **Story**     | characters who speak when clicked, scene by scene     | When clicked, Say, scenes                    |

A fourth, a shooter (Shoots, health, things that disappear), is the
natural next. It waits on whether Shoots reads well as one sentence.

Paths share their first lessons (put an actor on the stage, give it a
picture, press Play) and their last (a title scene, an ending). A learner
on a second path is not asked to repeat the shared ones. What they have
been granted stays granted, so a second game starts with a fuller card
than the first did, and may use the first path's verbs in the second
path's game. That is the replay value: the second game is not the same
lessons with other pictures.

Tiers still exist and are what a single level sets. A path walks them: its
first lessons are **place**, its middle is **verbs**, its end is
**events**.

### Graduating

A finished game is upgraded into the older progression. The learner's
project is the same files, so the upgrade changes two settings and no
file: the interface becomes full, and the catalogue becomes World Lab's.

What the learner sees first in the full editor is their own game: the
actors they made, now with the traits their ticks elected and the handlers
their events wrote, and the rules those brought. The first older lessons
can therefore be about reading what they already built, which is a better
first lesson in traits than a stranger's project.

What they keep. A learner who used Falls for a month has not learned what
Gravity's properties are, but should not be made to earn the rule their
own game already runs on. So graduating grants, in the older catalogue,
every stock rule and actor the upgraded project holds. It does not mark
the lessons that teach them as done. The tiles stay open to take.

Graduating is offered at the end of a path and is one-way for that project
in practice: nothing stops it opening in the mode again, but a project
edited in the full editor will hold things the card lists as "more
things". The learner's other starter games stay in the mode until upgraded
themselves.

## Collector, and what it found

BUILT, December 2026 (`fixtures/collector`): a project written for the
mode, and the `starter` scenario. A walled room seen from above with a
Hero, three Gems and a Bat. No actor has code or a verb, so nothing moves.
One thing is written in: a Wall is a wall or a floor, the card's verb, held
from the start.

Played through in a browser from the card alone. Hero: Moves with the
arrow keys, Collects things, Has health. Gem: Can be picked up. Bat: Chases
the Hero, Hurts what it touches. It is a game: the Hero moves, stops at the walls and takes a
gem, and the Bat comes after it and drains its health bar.

What that found, in the order a child would meet it. 1, 2 and 3 are
answered by the game's card, below, and 5 by a verb. The rest are OPEN.

1. **Nothing happened when health ran out.** The bar emptied and the Hero
   played on.
2. **Nothing said the game was won.** Three gems taken and the room was
   empty and silent.
3. **The score was counted and not shown.** Collects things scored then,
   and the scoreboard is the game's, which had no card to be added from.
   Collecting no longer scores (see Decided), so until the events tier the
   score shown stays at 0.
4. **The Bat is on the Hero within seconds.** Chases had one speed. This
   was the case for words for numbers (slow, medium, fast). BUILT: see
   Build order, step 2.
5. **A Gem could not be made by the child.** That a Gem can be collected
   was a trait written into its file, so a second kind of treasure made
   with New actor could not be. BUILT: "Can be picked up" is a verb
   (`can-be-collected`), and the Gem starts without it.
6. **A wall was solid and not ground.** A Hero given Walks and jumps fell
   to the wall, stood on it and could not jump: a jump is from ground, and
   the Wall elected Solid alone. BUILT: seen from the side, the Wall holds
   two verbs, "Is solid" and "Is a floor", which elect one trait each. "Is a
   floor" alone is a platform jumped up through from below; "Is solid" alone
   is a surface nothing may jump from. From above, and on a grid, the Wall is
   "Is solid" alone, offered in every kind of game. A floor's landing is
   measured from where it was the frame before, so a rider on one that rises
   lands on it each frame though nothing solid pushes it out.

1, 2 and 3 were one missing idea: the GAME has things to say and the mode
had only actors' cards.

## The game's card

BUILT, December 2026. With no actor in hand, the card at the foot of the
palette is the game's. It has no picture and no Change picture. Its list
is headed "This game…", and holds the game's rules, added with "+ Add a
rule" (the dialog "Add a rule to the game") and taken away as an actor's
abilities are. An actor's card says "+ Add an ability", and its list is
headed "The ⟨name⟩…": each line finishes the sentence ("The Bat… Chases
Hero"). Both names were the user's, 2026-12-11.

The game's card and the camera's say "This game…" and "The camera…" in
the head, in place of their names, saving the line an actor's card spends
on its own (the user's, 2026-12-12).

An actor's card has a pen beside its name that renames the actor, by the
file menus' Rename (`fileActs`), which rewrites every reference to it.

| The card says                        | Asks       | What it writes (`actors/enhance`)                  |
| ------------------------------------ | ---------- | -------------------------------------------------- |
| Has gravity, Strength ⟨normal⟩       |            | `game-gravity`: the Gravity rule                   |
| Has a score                          |            | `hud-score`: a Scoreboard on the HUD               |
| Is won when every ⟨Gem⟩ is collected | Every what | `won-when-collected`: a handler on the Main Screen |
| Is over when ⟨Hero⟩ is out of health | Who        | `lost-when-out`: a handler on the Main Screen      |

- **Has gravity** is held whenever the project has the Gravity rule, given
  here or brought by an ability that falls or jumps. Its strength (weak
  4.5, normal 9, strong 18) is the game's setting, kept in the Main
  Screen's `rules`, and a Change block. While an actor wears a trait of
  Gravity, or of a rule that uses it, its × is disabled and its tooltip
  says who needs it ("Hero and Wall need it"). Taken away, the rule's file
  goes, and the strength with it (`Enhancement.requiredBy`, `remove`).
- **A setting** is a line of its own under its ability or rule, said by
  its label: "Speed: ⟨medium⟩".
- OPEN, the user's idea to try: in place of a disabled ×, ask to confirm,
  list the abilities that need the rule, and take them all away with it.

The card is the actor in hand from the palette, else the actor of the
placement clicked on the stage. Over it, New actor, and with an actor's
card shown, Game rules, which puts the actor down and lets go of what is
selected on the stage.

The HUD (`actors/enhance/hud`) is a strip over the top of the game, a
tile high and black at half strength, placed on the Main Screen in no
region of its layout, so the Viewport keeps the whole window and a scene
one screen big shows its bottom row. The full lab's Has a score docks a
bar instead (`scoreboard`). What is on the strip is laid out from what the
screen holds, each time something is added or taken away: the score on
the left, a bar placed on the screen on the right, each half a tile high.
One on a side sits in the strip's middle; a second goes beneath it and
the first moves up; a side with more than two makes the strip a tile
taller for every two. Words are drawn from the middle of their box,
anchored to their side, so a Label's middle goes at the 8px margin and a
bar's face inside it. With nothing on it, the strip goes.

Has health has a setting, Amount, the Health rule's `most health`;
setting it sets `health` to the same number, so the actor starts full
(`StarterVerbSettingSpec.alsoSets`). Taking the ability away takes both
values. Amount and Walks and jumps' Jumps are whole numbers, so the card
counts them, `−` and `+` by one beside the number, no lower than 1
(`StarterVerbSettingSpec.count`); a list of words was a list of some
amounts and not others. Their simple blocks take a number, as `damage`
and `heal` always have. A setting that is not a count keeps its words.

Shows the health of ⟨whom⟩ (`hud-health`) is the game's rule, offered
once some kind has health. It places a HUD Health on the HUD, at the top
right: a kind acting like the Health Bar that wears the Health rule's Shows
Health, whose step fills `shown health` each frame from the first actor of
the kind its `whose health` names, and which draws the bar from it. It is
told whose health in its own file's code (`when this actor is created: set
whose health of this actor to ⟨Hero⟩`), since a placement on the Main
Screen cannot name a kind in another scene; the game's code holds nothing
about it, so a learner's code view shows nothing they cannot find. One
kind at a time; telling it another gives the first its bar back. While a
kind is shown its own bar over its head is left off
(`health.withoutRidingBar`), so nobody wears two, and its Has health × is
disabled, its tooltip saying "The game shows its health on the HUD".
Other kinds with health keep the bar over their heads, so the Hero's health
is on the HUD and each Bat's is over the Bat.

Enemies (ENEMIES_PLAN.md). Beside Walks back and forth and Chases, the
card offers what the library already had: Turns round at walls, Runs from
⟨whom⟩, Hunts ⟨whom⟩ when near, Flies after ⟨whom⟩ and Shoots ⟨what⟩.

Switches and channels (CHANNELS_PLAN.md). Is a lever, Is a plate, Opens
with a switch and Works levers; a lever is flipped with E by whatever
works levers. A switch and a wall are linked by their channel, a color
each placement keeps for itself, shown as a swatch under it on the stage
and as `Channel ⟨Red ▾⟩` on its card.

Keys and doors. A thing that Goes in the bag (`actors/enhance/bag`) can be
collected and carried, and everything that collects is given a bag
(Inventory's Carries); Collects things gives one too where something already
goes in a bag. Carries reacts to `collects` (RULE_EDITOR_PLAN.md,
"Reactions"): what a carrier collects goes in its bag when it can be
carried and is not there already, so a Key walked into is in the bag with
no code, and a Coin is only counted. `takes` puts a thing in the bag under
the same test, so a handler that also says `takes` keeps one key, not
two. `⟨Hero⟩ has a ⟨Key⟩?` is in
Ask and `⟨Hero⟩ spends a ⟨Key⟩` in Do. A door is the learner's code: `when
⟨Hero⟩ starts touching ⟨Door⟩: if ⟨Hero⟩ has a ⟨Key⟩?, ⟨Hero⟩ spends a
⟨Key⟩ and the Door is removed`. Stock Key (Can Be Collected, Can Be
Carried, a gold key picture) and Door (Solid, the door picture) are
templates in New actor, unlocked by `adventure/keys`.

Shows the bag of ⟨whom⟩ (`hud-bag`) puts a HUD Bag in the middle of the
HUD: a kind wearing Inventory's Shows a Bag, told in its own code whose bag
(any kind that carries or collects), drawing `draw the pictures of ⟨things
of ⟨whose bag of this actor⟩⟩ in a row` — a drawing cannot loop, so the
row is the engine's (`drawPictures`), each actor's picture its current
frame. The HUD's middle stacks as its sides do.

BUILT, the user's call, 2026-12-11: a trait handles an event for every
actor wearing it (a reaction), so the bag keeps by reacting to `collects`
rather than by a step watching each frame. The collect, the keeping and
whatever a learner's handler does about it settle in the same frame
(`EventQueue.flush`).

An ending is offered only where something can bring it. "Is over when"
lists the actors that have health, and is left off the pop-up when none
has. "Is won when" lists the actors that can be collected.

Both endings are the Goals rule's (`win the game`, `lose the game`), and
both bring one Banner: an actor over the middle of the screen that says
YOU WIN or GAME OVER. The actor that ran out of health is removed.

Winning asks Collection `every ⟨kind⟩ is collected?`, which goes by what
is not yet taken, not what is left in the world. A thing collected stays
in the world until the tick ends, and two can be collected in one tick.

Taking one away takes its handler from the screen, and the Banner with the
last ending, and the Scoreboard with the bar it sat in (see "Taking a verb
away").

Played in a browser on Collector: the score shows, the Hero goes and the
screen says GAME OVER. The score counted then; it no longer does without
a handler (see Decided). YOU WIN is checked by a test that
plays the game, two gems taken in one tick.

OPEN:

- **The game goes on after it ends.** The Bat still flies and a Hero that
  has won can still be hurt. Goals stops nothing, by design: what stopping
  means differs by game. The mode wants one answer, and has none.
- **Starting again is a stack, not a button.** `restart the current scene`
  puts the level back, `start again` (Goals) puts the game back to neither
  won nor lost, and `reset the score` the score. The Banner clears when it
  sees a new game. Nothing offers the three as one "play again".
- **An ending is the whole game's.** The last Gem of one scene wins the
  game though another scene holds more. A stack can now say otherwise:
  "if this is the last scene?, win the game, else start the next scene". The
  win verb does not write that stack.
- **One of each.** The game is won by one kind and lost by one kind.
- **The Banner is white words with nothing behind them.** It reads on
  Collector's dark floor and would not on a pale one.
- **The words are fixed.** A learner cannot change what the Banner says
  until the events tier, or the full lab.

## One workspace

Decided by the user, 2026-12-10. A starter game has one workspace, the
game's. It is not one per scene and not one per actor.

- **Per game, not per scene.** A stack in a scene's own code would be
  written again in each scene, and a second scene would score nothing
  until it was. The Main Screen's code hears a kind wherever its actors
  are, across scene loads.
- **An actor's code is hidden.** What a verb writes into an actor's file is
  not shown. Verbs are on cards; events are in the workspace.
- **Later**: an actor's code shown read-only, and a rule opened to be read.
  Not designed here.
- **For one scene alone**, an event in the same workspace, `when ⟨this
scene⟩ starts`, and no second workspace.

In the full lab the opposite holds, and stays: most code is an actor's own.
A stack that names a kind from the screen is ordinary World Lab code, so a
starter project opens there as it is.

## Taking a verb away

A learner in the full lab who regrets an enhancement opens the actor and
deletes what it wrote. A learner here cannot open the actor, so the mode
has to take it back for them.

No enhancement says how to undo itself, and there are thirty. So one
function undoes any of them (`withoutEnhancement`):

1. It asks what the enhancement WRITES, by applying it to a copy of the
   actor with nothing in it: the traits, the properties, the handlers, the
   values and the variables.
2. It works out the same for every other enhancement the actor has, and
   holds those back. Walks and jumps elects the trait Falls elects, so
   taking Falls from an actor that still walks and jumps leaves the trait.
3. It takes the rest out of the real actor.

A handler is taken out only where it is, block for block, what the
enhancement writes. One changed since is the learner's and stays. That
cannot happen in the mode, and matters when the project is opened in the
full editor after graduating.

The game's verbs are taken from the Main Screen the same way. What one
writes there is a placement, the region of the layout it is docked in, a
handler and a camera's aim. The screen with nothing on it is the screen
with only its Viewports.

The files an enhancement brought stay: its rules, and an actor such as the
Speech Bubble. A rule nobody elects does nothing, and another actor may
still use them.

The full lab's Enhance checklist could untick with the same function. It
does not yet.

## What exists, and what is missing

Exists: the scene editor and its keyboard placing; the Actor Palette; the
Enhance checklist and its patches (`actors/enhance`); the Actor Creator;
event pages and handlers as data; the shelf gate and its block and
category unlocks (`progression/types`); App Builder's allowlists; sound
blocks; simple colors.

Missing, each checked against the code:

1. **A mode setting.** `levelData.mode` is `game` or `app`, which says what
   is made. This says how much editor there is, and an app could want it
   too. A second key, `interface: 'place' | 'verbs' | 'events'`, absent
   meaning full.
2. **The card.** A new view. Its Can list is `EnhancementChecklist` with an
   allowlist and other sentences; its When list is new.
3. ~~**Reading a verb back.**~~ Exists: every enhancement answers
   `applied(source, target)`, which the Enhance checklist ticks from.
4. **An event that brings its trait.** Adding a handler from a list has to
   elect the trait and import the rule. Enhance does this for verbs
   (`needsRules`); events do not.
5. ~~**Words for numbers.**~~ BUILT for Chases: slow, medium and fast
   over its speed. A verb's settings are the mode's (`STARTER_VERBS`), not
   the enhancement's.
6. ~~**Say.**~~ BUILT, December 2026: the Speech rule, the Speech Bubble
   and the "Says things in a bubble" enhancement (specs/ENHANCEMENTS.md).
   `make ⟨actor⟩ say ⟨words⟩ for ⟨seconds⟩ seconds` is the block. The mode
   still has to offer it with the actor and the seconds filled in.
7. **Wait.** No block pauses a stack. A timer and a second handler is the
   lab's answer and is too much for this tier. To be assessed; it may be a
   reason to leave waiting out.
8. **Touch controls on Play.** For tablets, which is where this age group
   works.
9. **A flat toolbox.** One list with no drawers, from an allowlist of
   block types.
10. **The choices row on the stage.** New. It reads and writes placement
    properties the inspector already does.
11. **The scene strip.** The switcher's pictures of each scene exist
    (SHELL_FINISH_PLAN.md). BUILT: the strip, and an order among scenes that
    "next scene" follows.
12. **Grants that are rows of the card.** An unlock names a rule, an
    actor, a block, a category or an affordance (`progression/types`).
    None names an enhancement or an event offered on the card.
13. **A project carried between lessons.** A lesson today opens on its own
    starting project. A path needs the learner's project from the lesson
    before, and a check that reads it.
14. **One catalogue leading to another.** `catalogues.ts` says outright
    that no tree requires another and no learner is on two. Graduating
    asks for both: a grant made in one catalogue from a project made in
    another.

## Accessibility

To be recorded in ACCESSIBILITY.md as each part is built. Known now:

- The card is a form and should need no drag: a checklist, a list of
  events, and stacks edited from the keyboard as any workspace is.
- Words for numbers must be a real choice control, not a styled slider.
- Reading level is part of the interface. Every sentence on the card is
  read aloud on request; undecided whether that is built with the mode or
  after.
- Play's touch controls need names, and must not be the only way to play.

## Build order

1. The setting, and the **place** tier.
   - BUILT, December 2026: `levelData.interface` (`starterMode`), and the
     scene editor with its chrome left out. A starter level's stage has the
     palette's tiles, undo, redo and the zoom. It has no breadcrumb, size
     fields, pages, tabs, Open, Delete, Add New Actor, layers, code,
     order bar, records, inspector or grips, and a placement on any layer
     can be clicked. The `starter` scenario shows it.
   - BUILT: the choices (`StarterChoices`, `starterChoices`). With a
     placement selected, a bar along the foot of the stage offers Size
     (small, medium, big), Facing (left, right), Turn (a quarter on), To
     front, To back and Remove. A bar at the foot, not a row beside the
     actor: beside it, it covered the neighbours and moved as the actor
     was dragged. Front and behind are two buttons, since "in front" is
     against whatever overlaps, not a state to mark.
   - BUILT: the scene's choices (`StarterSceneChoices`). With nothing
     selected, the same bar says the scene's Background on a button:
     Color, the default, or a picture's name. The button opens a chooser
     (`StarterBackgroundButton`): a grid of Color, then the pictures the
     learner uploaded or drew, then every stock background, as though the
     project held them all. A stock one is put in the project the first
     time it is chosen. Above the grid, Upload… and Build from words… make a
     background of the learner's own. With Color, a swatch beside the
     button opens the picker, with no hex to type; with a picture there is
     nothing more to set (December 2026: Fit, Stretch or Tile, is gone; the
     stock backgrounds are square and none tiles). It writes what the scene's inspector
     would: the back
     layer's background, or a screen's own, and the scene's background
     color. The offset is not offered.
   - BUILT, December 2026: beside a picture, Distance: Close, Near or Far.
     Close is the actors' layer, where the picture moves with the scene.
     Near and Far are two layers of the World behind it, `near` at depth 2
     and `far` at depth 4 (core/Layer), which move a half and a quarter as
     far as the camera; the World gets both the first time one is chosen, and
     the scene's picture moves to the layer named (`starterDistance`). The
     choice is shown only where the camera has somewhere to go: a scene
     larger than what the camera takes in at its zoom. An actor's layer
     cannot be moved back without the actors, hence layers of their own.
   - BUILT: on a line of its own under the background, Scene size: Small,
     Medium or Large, 10, 20 or 30 tiles square (`STARTER_SCENE_SIZES`). Ten
     is the viewport, and stays so; a bigger scene is more screens of it. A
     scene of any other size marks none. Picking one frames the whole scene on
     the stage. Placements stay where they are, as the full editor's size
     fields leave them, so a room walled at ten keeps its walls there. A
     screen offers no size.
   - BUILT: a scene bigger than the viewport has a camera card. Camera, under
     New actor while the scene is Medium or Large, opens it; choosing an actor
     or Game rules puts it away. Its abilities are camera traits on the
     game Viewport, where the camera inspector keeps them
     (`actors/enhance/cameraAbilities`, `Enhancement.subject` `camera`):
     Follows ⟨whom⟩, Catches up smoothly (Speed: slow, medium, fast, Camera
     Ease's `smoothness`), Ignores small moves, and Stays inside the scene.
     Taking one away takes its trait and its rule's values; the rule stays
     in the project. The full editor's shelf does not offer them.
   - BUILT, December 2026: the camera's card has Zoom: Normal, Zoomed out
     or Zoomed in, the camera's `zoom` at 1, 0.5 or 2 on the game Viewport's
     stored camera; a zoom the full lab set to anything else is listed as it
     is. The Do drawer has `make the camera ⟨zoomed in⟩` for the game's
     camera (`World.gameCamera`), and the full toolbox has that with
     `set zoom of ⟨camera⟩ to ⟨number⟩` and `zoom of ⟨camera⟩`.
   - OPEN: a Small scene has no camera card, so it cannot be zoomed in from
     the card, though zoomed in its camera would have somewhere to go.
     Deferred, the user's call, 2026-12-14.
   - OPEN: zoomed out, a camera that follows nobody shows the space past
     the scene's left and top, since a zoom is about the view's middle.
   - BUILT: the camera's card is gone while the scene is Small, and what it
     was given stays on the camera, ready for when the scene grows again. A
     camera that follows still moves on a scene one screen big. Kept on
     purpose, the user's call, 2026-12-11.
   - OPEN: a color set from the bar cannot be taken off there; the scene's
     inspector, which a starter level hides, is the only way back to none.
   - BUILT: the scene strip (`SceneStrip`). The project's scenes as a row of
     pictures under the stage, the one on the stage marked, and New scene.
     A starter level opened on a Screen goes to its first scene.
   - BUILT, December 2026: an order among scenes (`sceneOrder`). A scene
     file holds its place as `order`. The strip lists scenes left to right
     by it, then by name with numbers read as numbers, and `start the next
scene` and `this is the last scene?` go by the same order: the game
     registers its scenes in it. A scene with no place comes before those
     with one. A new scene is given the place after the last. In the strip
     a scene is dragged to a new place, or the one on the stage is moved a
     place by two buttons under it; either numbers every scene. The game
     takes the new order when the lab next compiles, a second or two after
     the move.
   - OPEN: the scene the game starts on is the World's, wherever it is in
     the order. Moved off the first place, `start the next scene` goes on
     from where it sits and never reaches the scenes before it.
   - OPEN: New scene asks for a name in the lab's "New scene" dialog. A
     scene cannot be renamed, copied or removed from the strip.
   - BUILT: a scene that names no color is `#002752`, a deep blue, on the
     stage and in the game (`engine/core/sceneColor`); a screen stays
     see-through. The bar's swatch shows it.
   - BUILT: the column's Toolbox head and the stage's Workspace head share
     one row, each its own section of the lab's panel heads. The code view
     has the Workspace head alone, over the drawers and the workspace.
   - BUILT: the code view's head has the lab's JavaScript button, which
     shows what the game's code becomes, in the same panel; Back, or the
     button again, returns to the blocks.
   - BUILT: `when ⟨actor⟩ leaves the ⟨(any) edge⟩ of the scene` says which
     edge it went out by: left, right, top or bottom, the one it is
     furthest past (`engine/rules/spatial`, the engine's Edge enum). It is
     under When. An engine event may now carry values and a filter as a
     rule's designed event does (`GameEvent.parts`), and a value's chip may
     say its name after its choice (`wordAfter`), as `(any) edge` does.
   - BUILT: an actor can be kept inside the scene: Stays inside the scene
     (every edge) and Stops at the sides (left and right, so it may still
     fall off the bottom), the Boundaries rule's traits as rows
     (`actors/enhance/stays`). The full shelf has Stops at the top and bottom
     as well. The three are one choice of edges; giving one replaces another.
   - BUILT: ladders. A stock Ladder (`actors/stock/ladder`) is a template
     in New actor: the `ladder` picture, Can Be Climbed and Acts as Ground,
     so a climber goes up and down it and stands on its top. Any actor can
     be made one with Is a ladder (`actors/enhance/ladder`). Climbs ladders
     (`climbs-with-arrows`, up and down arrows) is offered once the project
     has something climbable, as a pair's other end is; it wears Climbs,
     which uses Affected by Gravity, so a climber also falls.
   - BUILT: a rule's blocks are worded in lower case as every other block
     is: `invert gravity`, not `Invert Gravity`.
   - BUILT: a scene STARTS: `when a scene starts`, `when this scene starts`,
     `start scene ⟨…⟩`, `start the next scene`, `restart the current scene`,
     and `world.startScene` in what they generate. Unloading keeps its word.
   - BUILT: the lab around the stage. A starter level has the
     instructions, the editor and the game. The console, the AI tutor's
     tab, the documentation link, the block color setting and the way to
     the older progression's map are left out.
   - BUILT: the palette lists the actors that are for a game. One that
     says it is for an interface is left out. The `starter` scenario's
     Label and Progress Bar say nothing, which reads as a game's, so they
     are listed; a project written for the mode would say.
   - BUILT: the kind menus of the blocks leave out the interface actors
     too (`moduleOptions.setInterfaceActorsHidden`); a block that already
     names one keeps it on offer, or Blockly would refuse the value on
     load.
   - BUILT: a new event is added by one dashed outline of an empty block,
     dimple and all, saying "+ Add Event", after the last section
     (`addSectionButtons.drawAddEventBox`). No "+" in the gaps. Its menu is
     the "+"'s, and the event picked is put where the outline was. An
     event's hat is told by its type, `world_on_`; a question named so
     (`this is the last scene?`, once) was offered as an event.
2. The card with Looks like and Can: the **verbs** tier.
   - BUILT, December 2026: the card (`StarterCard`, `starterVerbs`), at
     the foot of the palette for the actor in hand. Its picture and name,
     and under Can the verbs the actor HAS, each with a button that takes
     it away. Only what it has: a list of everything, mostly unticked,
     was eleven lines to read to learn that a Ball does nothing.
   - BUILT: Add opens a pop-up of what the actor could be given
     (`StarterVerbDialog`). Each is a tile with a moving picture, the
     sentence, and one line about it. The picture is a rule's demo strip
     (RULE_DEMOS.md), still until the tile is looked at or picked.
     Picking one and pressing Add gives it at once and the game restarts
     with it. Chases asks whom, under the tiles, once it is picked. The
     verbs are an allowlist, `STARTER_VERBS`: twelve enhancements for an
     actor, each with the mode's own sentence, line and picture.
   - BUILT: a held verb that asked keeps its answer as a list on its
     line, "Chases ⟨Hero ▾⟩", and choosing another tells it that one. The
     same for the game's two endings. The list holds the game's actors:
     one that says it is for an interface is left out. Read-only, the
     line is words: "Chases Hero".
   - BUILT: taking a verb away, for any enhancement
     (`actors/enhance/unenhance`). See below.
   - BUILT: Looks like. Change picture opens the lab's picture palette
     (`appearance/usePicturePicker`): the project's pictures, a sheet as
     its cells, and Import for the library's. The one chosen is the
     actor's Main as one still picture; a Main that moved is replaced.
     The palette, the card and the stage draw it at once.
   - OPEN: painting one. The image editor is another page, and the mode
     has no way to it and back.
   - BUILT: words for numbers. A card verb may list settings, each a
     value of the actor chosen from a short list on the held verb's line.
     Taking the verb away takes the value. Asked for by the user,
     2026-12-10.
   - BUILT, 2026-12-11: the words are the rule's, and the rule says which
     of its blocks are simple. Asked for by the user: one flag, and
     gravity's settings on the card and as blocks alike. - In `scripts/rules`, an event, a block or a property may say
     `simple: true`, and a number property may say `words`, its values
     by name in order. Both are kept in the rule's document and in its
     rows' `data`, which Blockly saves with the block, so an edited rule
     keeps them. - A worded property has a block of its words, `⟨high ▾⟩`, reporting
     the number. - A starter level's drawers take every held rule's simple members
     after their own: events under When, actions and settings under Do,
     questions and a simple true-or-false property under Control. A
     socket that takes an actor starts on `subject actor`; a worded
     setting starts on its default's word. A trait's own member is
     offered only while some actor in the project wears the trait
     (`requires` included); the rule's own members whenever it is held.
     BUILT, 2026-12-15: a rule brought in for one trait offered every
     other trait's blocks, so a game that only collected offered
     `stomps`. - A card verb names a setting by rule and property (`settingsFrom`);
     its words, its default and its setter are read from the project's
     copy of the rule. A project without the rule offers no list. - Marked: Gravity's `starts falling`, `stops falling`, `is on the
ground?`, `falling`, `invert gravity`, and `gravity scale` (slow 0.5,
     medium 1, fast 2); Jumping's `jumps`, `can jump?`, `make ⟨actor⟩
jump`, `jump strength` (low 3.5, medium 5, high 6) and `jumps
allowed` (once, twice, three times); Steering's `chase speed` (slow
     0.5, medium 1, fast 1.5). - On the card: Chases' Speed, Falls' Speed, and Walks and jumps'
     Jump and Jumps.
   - BUILT, 2026-12-11: the drawers by what a block is, at the user's
     word. When (events), Do (actions only), Change (setters), Look (size,
     turn, face), Ask (questions), Control (`if`, `repeat`,
     compare, and/or/not, a number). Since 2026-12-14 there is no Know: a
     getter follows its setter in Change, and a value with no setter is
     there alone. Each drawer has a Font Awesome icon before its name
     (`STARTER_BLOCKS`): bell-ring, bolt-lightning, crow, paintbrush,
     cloud-question, brain-circuit. OPEN: Change was asked an owl, which
     Font Awesome 6.7 does not have; a crow stands in. Look, Change and Ask begin with
     `any ⟨kind⟩`, so a stack can act on a kind and not only on one actor or
     all of them. A drawer with nothing offered is not shown, and nor is one
     holding only that.
   - BUILT: `⟨actor⟩ is falling?`, Gravity's question for its `falling`,
     marked simple in its place, so it is asked rather than got.
   - BUILT: `when a scene starts`, a hat for the game's code: each time the
     World loads a scene by its id, the first at the start included
     (`engine/core/sceneEvents`). It is under When, and in the lab's Scene
     drawer.
   - BUILT: the touching events' other actor is called `touched`, not
     `other`.
   - BUILT: an event may say what its subject is called
     (`GameEvent.subjectName`), and `subject actor` under its hat says that:
     `created` under `when ⟨actor⟩ is created`.
   - BUILT: a rule's event about an actor may say the same: its member's
     `subject`, kept in the row's data, set by the rule script's
     `event(parts, {subject})` and in the Rule Editor on the event's page,
     "What a handler calls the actor it happens to". `collects` calls its
     subject `collector`. A world's event happens to nobody and has no
     such field.
   - BUILT: in the game's code an actor socket starts on `subject actor`
     under a hat about an actor, and on `all actors` under one about nobody
     (`when a scene starts`, a world event). It moves with the
     block. Every other file keeps `this actor`.
   - OPEN: a simple block says what its rule says: "set gravity scale of",
     "invert gravity", "get falling of". A rule cannot yet give a simple
     block words of its own.
   - OPEN: no other rule is marked yet: walking speed, health, patrolling.
   - BUILT: the game's card, with Has a score and the two endings.
     See "The game's card".
   - OPEN: Shoots. It asks what to shoot, which wants a sentence of its
     own.
   - OPEN: Has health and Hurts what it touches share one picture.
   - BUILT, in part: New actor, under the card, opens the lab's Actor
     Creator for a game's actor, and the one made is in hand.
   - OPEN: the Creator is the full lab's. It asks where the actor comes
     from in the lab's words and offers the whole Enhance shelf at its
     last step, not the mode's twelve verbs.
   - OPEN: an actor cannot be renamed or removed from the project.
3. The **events** tier: the game's code.

   - BUILT, December 2026: Scene and Code, a toggle at the right of the
     panel's head, as the full lab's Editor and Code. The head is the
     lab's own (`PanelContainer`), says Workspace over both views, and
     holds undo and redo at its left: the scene's over the scene, Blockly's
     over the code. Code is ONE workspace for
     the game, the Main Screen's, shown from whichever scene is on the
     stage. A stack there names a kind, "when any ⟨Hero⟩ collects ⟨some
     actor⟩", and is heard in every scene. See "One workspace" below.
   - BUILT: its toolbox is drawers of When and Do (`STARTER_BLOCKS`), an
     allowlist of the blocks the project's rules bring.
   - BUILT: the card's game verbs are stacks in it, since that is where
     they write. One edited there is kept when the verb is taken away.
   - BUILT: the score's blocks come with the game's verb. "Has a score"
     on the game's card brings the Scoring rule and the Scoreboard, and
     then the Do drawer offers `add ⟨10⟩ to the score`, `take ⟨10⟩ from
the score` and `reset the score`. What scores is the learner's
     stacks. Asked for by the user, 2026-12-10. Collector no longer
     imports Scoring. `take … from the score` is new in the rule.
   - OPEN: taking "Has a score" away leaves the rule, so its blocks stay
     in the drawer and stacks that use them still run, with nothing shown.
   - OPEN: other events do not bring their trait or rule. The drawers
     hold what the project's rules already offer.
   - BUILT: the win verb reads as one question. Collection has a block
     for it, `every ⟨kind⟩ is collected?`, and the stack is "when any
     ⟨Gem⟩ is collected: if every ⟨Gem⟩ is collected?, win the game".
   - BUILT: the Do drawer's own starting values. `add ⟨10⟩ to the score`,
     and `remove actor ⟨subject actor⟩`, since the game's code has no
     `this actor`. `subject actor` is not in the drawer by itself: a hat's
     `+` offers it where it has a picture.
   - BUILT: a third drawer, Control: `if`, `repeat ⟨3⟩ times`, and the
     questions an `if` can ask of the project's rules (`every ⟨kind⟩ is
collected?`, `has health remaining?`). Asked for by the user,
     2026-12-10.
   - OPEN: `if` and `repeat` are offered to every level at the tier. They
     are to be locked until a lesson of the progression has taught each.
   - BUILT: the lab's logic blocks in Control: compare, and/or, not, a
     number, and `the score` once the game has one. "If the score is more
     than 50" can be said. Asked for by the user, 2026-12-10.
   - BUILT: three blocks for scenes in the Do drawer. Asked for by the
     user, 2026-12-10.

     - `start the next scene`, new: the scene after the World's, and nothing
       after the last.
     - `start scene ⟨scene⟩`, the lab's.
     - `restart the current scene`, new: the World's scene placed again, which
       restarts a level.

     All three are in the lab's Scene drawer too. With them `start again`,
     Goals' block, once the game has an ending.

   - BUILT: two questions in Control, `this is the last scene?` and `the
current scene is ⟨scene⟩ ?`. Asked for by the user, 2026-12-10.
   - BUILT: a fourth drawer, Look, between Do and Control, and a Look
     category after Actor in the full lab (`engine/rules/looks`). Asked for
     by the user, 2026-12-10 and 2026-12-11. - Size: `make ⟨actor⟩ ⟨small/medium/large⟩` (half, its own, twice),
     `grow ⟨actor⟩` and `shrink ⟨actor⟩` (a quarter bigger, and back),
     `make ⟨actor⟩ the same size as ⟨actor⟩`. - Turning: `turn ⟨actor⟩ ⟨left/right⟩` (a quarter turn), `turn
⟨actor⟩ toward ⟨up/down/left/right⟩` (pointing that way whatever way
     it pointed), `turn ⟨actor⟩ the same direction as ⟨actor⟩`. - Facing: `face ⟨actor⟩ ⟨left/right⟩` (the stage's Facing: right as
     drawn, left mirrored), `face ⟨actor⟩ the same way as ⟨actor⟩`. - Questions: `⟨actor⟩ is ⟨small/medium/large⟩ ?`, `⟨actor⟩ is turned
⟨up/down/left/right⟩ ?` (to the nearest quarter turn), `⟨actor⟩ is
facing ⟨left/right⟩ ?`. - Size is a range when asked, since grow and shrink leave sizes no word
     names: large is large's size or bigger, small is small's or smaller,
     medium is everything between. - Each acts on the actor's own transform, so size keeps facing, facing
     keeps size, and a carried actor is asked about itself. The size words
     are against the actor's scale, not its kind's. - In the starter drawer each starts on `subject actor`, and a copy
     from another on `object actor`.
   - BUILT: with a kind in hand, the bar under the stage shows Size,
     Facing and Turn alone: what the next one put down will be, which the
     ghost shows. Medium, facing right and unturned unless said. The size
     is kept from kind to kind; facing and turn start over with each. A
     starter level's alone. The selection's Size says Large for what it
     called Big. Size was three buttons over the palette (the user,
     2026-12-10) and moved here, with the other two, on 2026-12-13.
   - BUILT: a small thing snaps by the quarter tile and a thing bigger than
     a tile by the half (specs/BOXES_PLAN.md, "A kind with no box"). In the
     full lab too.
   - OPEN: undo over the scene does not take back what the card did,
     which is written to an actor's file and not the scene's.
   - OPEN: the blocks say "scene" and the strip says "scene".
   - OPEN: the words are the full lab's. A hat reads "is collected by
     some ⟨actor⟩", and `subject actor` loose in the drawer has no picture
     until it is under a hat.
   - OPEN: Collector has no sounds, so `play sound` offers none.
   - OPEN: `when ⟨this scene⟩ starts`, for what one scene alone does.
   - OPEN: Wait, and the rest of "Blocks under an event".

4. Wait, after its own assessment. Say is built.
5. The second catalogue, grants that are rows of the card, and a project
   carried between lessons.
6. One path, Collector, written end to end and tried with learners of the
   age. Then Jumper and Story.
7. Graduating.

## Decided

Answered by the user, 2026-12-10.

- **Who it is for.** Third grade, readers of about eight to ten. A
  pre-reader mode is a different design and is not this one.
- **A level's setting.** The mode is set by a level, not chosen by a
  learner at New Project.
- **Several scenes, as scenes.**
- **Choices, not handles**, for the size and other properties of an actor
  on the stage.
- **Its own progression**, of guided lessons that build a game a piece at
  a time, unlocking parts of the full lab as they go.
- **Several game types**, each a path, so a learner has a choice and a
  reason to come back.
- **Graduating by upgrading a game** into the older progression.

Answered by the user, 2026-12-10, after the game's card.

- **Collecting does not score.** Collects things gives the trait and
  nothing else. What happens when a thing is taken is the learner's to
  say, under "When it is collected" or "When it collects something":
  play a sound, add points, with the blocks the game's rules bring.
- **Points are blocks, not a verb.** No "Awards points ⟨amount⟩" trait and
  no amount on Can be picked up. `add ⟨n⟩ to the score` under an event.
- **Whom a verb was told stays a list on the card**, to be changed there.
- **What can be collected is a verb**, given to an actor, not assumed of
  one.
- **Solid and ground stay two traits.** Each alone has a use.

A starter game below the events tier shows a score that does not move.

## Open

- **A fifth tier** between events and full: `if`, `repeat`, random
  numbers, one number of the actor's own. Recommended. It may instead be
  the last lessons of each path.
- **Which paths, and how many at first.** Three are suggested. One built
  and tried is worth more than three written.
- **How a path is chosen.** A picture of each finished game, played before
  it is picked, is the suggestion.
- **What graduating grants.** The suggestion is every stock rule and actor
  the project holds, with no lesson marked done. The alternative is
  nothing, and the older tree's first lessons hand them over.
- **Where a carried project lives** between lessons, and what a teacher
  sees of it. This is the host's question as much as the lab's.
- **Free play in the mode.** Whether a learner who has finished a path can
  start a game of their own with the card they have earned. It would make
  the mode a learner's as well as a level's, which Decided says it is not
  yet.
- **Free-form text.** Whether a learner at this tier types an actor's
  name, or picks from words.
- **Reading aloud.** Whether the card's sentences are spoken on request
  from the first build or after.
- **The shorter sentences.** Whether the full lab's Enhance list takes the
  mode's wording.
