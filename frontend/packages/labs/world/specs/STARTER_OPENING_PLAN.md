# The starter's opening

BUILT, 2026-12-12, from a conversation with the user.

A starter level offers 54 abilities in one flat list. The opening asks
what kind of game is being made, builds a first scene for it, asks a few
things about the player, and from then on lists first the abilities that
suit that kind of game.

## The dialog

Shown in place of the editor when a starter project is new: no actor
kinds and nothing placed. A level may turn it off (a lesson that walks
the learner through the same steps by hand).

Two columns. On the left, one thick button per kind of game and Skip
under them. On the right, a large preview. Choosing a button does not
accept it: it plays that kind's preview and shows its three points
beside it. A separate button accepts.

| Kind          | Points                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Top down      | Move in all directions. Great for mazes and large environments. Perfect for fantasy settings.                                  |
| Side scroller | Typically involve gravity, jumping, and falling. Involve careful movement and awareness. Great for higher difficulty gameplay. |
| Turn-based    | Gives you time to plan. All about strategy and thinking ahead. Wonderful for puzzles and casual play.                          |

**Skip** makes an empty scene. Every ability and rule is offered,
unsorted by kind, and the learner makes or imports their own actors.

## What accepting does

1. Makes a first scene for the kind, with a player actor placed in it.
2. Gives the game the rules the kind needs.
3. Asks about the player (below).
4. From then on, the Add list puts abilities that suit the kind first.

First scenes, as a draft:

| Kind          | Scene                                         | Game rules  |
| ------------- | --------------------------------------------- | ----------- |
| Top down      | A walled room, a Hero in it                   | none        |
| Side scroller | A floor, two platforms, a Hero on the floor   | Has gravity |
| Turn-based    | A walled room on the grid, a Hero in a square | Grid, Turns |

## Questions about the player

Asked one screen at a time after the scene is made. Each answer gives
or withholds an ability that exists today. Each screen can be skipped.

| Kind          | Question                 | Yes gives                 |
| ------------- | ------------------------ | ------------------------- |
| All           | Does it collect things?  | Collects things           |
| All           | Can it be hurt?          | Has health                |
| Top down      | (movement, not asked)    | Moves with the arrow keys |
| Side scroller | (movement, not asked)    | Walks and jumps           |
| Side scroller | Does it climb ladders?   | Climbs ladders            |
| Side scroller | Does it stomp on things? | Stomps                    |
| Turn-based    | (movement, not asked)    | Moves a square at a time  |

An answer that leaves a hint unmet (`specs/EXPECTS_PLAN.md`) puts the
warning mark on the player, and that mark is the learner's next step:
"Nothing can be picked up yet".

Hints run one way for most pairs today, from the thing to its user.
For an answer here to raise a mark, the reverse is added:

| Trait              | Will expect another actor that wears |
| ------------------ | ------------------------------------ |
| Stomps             | Can Be Stomped                       |
| Climbs             | Can Be Climbed                       |
| Flips Switches     | Is a Switch                          |
| Uses Teleport Pads | Is a Teleport Pad                    |
| Has Health         | something that deals damage          |

## Sorting the Add list

Each starter ability is tagged with the kinds of game it suits. The Add
list shows, under headings (Moving, Enemies, Things to use, Health, The
game), the abilities tagged for the chosen kind. The rest sit under a
"More abilities" row: demoted, never removed, since a second game is
meant to reuse the first game's abilities (`specs/STARTER_MODE_PLAN.md`,
"Several game types"). After Skip nothing is demoted.

A test fails on a starter ability with no tag.

Draft tags, for correction. T top down, S side scroller, G turn-based.

| Ability                                                                                                                                                                                                                             | Suits |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Moves with the arrow keys                                                                                                                                                                                                           | T     |
| Walks and jumps, Falls, Has gravity                                                                                                                                                                                                 | S     |
| Climbs ladders, Is a ladder, Stops at the sides                                                                                                                                                                                     | S     |
| Walks its platform, Hops, Flies after                                                                                                                                                                                               | S     |
| Stomps, Can be stomped                                                                                                                                                                                                              | S     |
| Moves a square at a time                                                                                                                                                                                                            | G     |
| Can be pushed, Steps toward                                                                                                                                                                                                         | G     |
| Wanders a square at a time, Paces a square at a time                                                                                                                                                                                | G     |
| Wanders about, Chases, Goes back home, Runs from                                                                                                                                                                                    | T     |
| Hunts when near                                                                                                                                                                                                                     | T S   |
| Walks back and forth, Turns round at walls                                                                                                                                                                                          | T S   |
| Shoots, Is knocked back when hurt                                                                                                                                                                                                   | T S   |
| Is a floor                                                                                                                                                                                                                          | S     |
| Everything else (collecting, the bag, levers, plates, switched walls, teleport pads, health, hurting, leaving behind, disappearing, saying, the camera's, the HUD's, the endings, button prompts, Stays inside the scene, Is solid) | T S G |

## As built

- **Where the kind is kept.** On the Main Screen's data, as `gameKind`:
  `top-down`, `side`, `turn-based`, or `any` once the question was
  skipped (`sceneEditor/screenProperties`). A level may say it instead,
  with `levelData.gameKind`; a level that does is never asked and brings
  its own first scene. The level's word wins.
- **When it is asked.** In a starter level past the `place` tier, with
  no kind said by the level or stored, and no game actor in the project.
  Closing the dialog puts it off until the project is next opened.
- **First scenes.** `sceneEditor/starterOpening.withOpening` writes them
  into the scene that is open: a Hero and a Wall are made, placed, and
  given the kind's abilities the way a card gives them. The Hero's way
  of moving is given, not asked.
- **Questions.** Collects and Can be hurt for every kind; Climbs ladders
  and Stomps for a side scroller. The abilities answered Yes are given
  together after the last, and the first hint that leaves unmet is then
  asked about (`specs/EXPECTS_PLAN.md`), which offers to make the actor
  it wants.
- **The Add list.** Under headings whenever it holds more than one
  group, with or without a kind (`gameKind.ABILITY_TAGS`). With a kind,
  what does not suit it is under "More abilities".
- **Previews.** One strip a kind, 320 pixels square a frame, recorded by
  `yarn build:demos` from a real project: the kind's first scene with
  gems and a Bat added, played by a script of keys
  (`sceneEditor/record`). A test plays the same game and fails if the
  Hero no longer collects every gem.

## OPEN

- **Ignoring the sorting later.** A way, on the game's card, to set a
  game back to `any`, and to choose a kind for a game that skipped.
- **A top-down game's card says "Has gravity".** Its Wall is a wall or a
  floor, which brings the Gravity rule, and the card reads the rule's
  presence. Nothing falls. The Collector level has the same line.
- **Abilities the questions want that do not exist.** Walking without
  jumping in a side scroller. Stopping at a ledge, for a player. Moving
  in four directions only, top down. Pushing, as the pusher's ability
  (today the pushed thing has it). Each is to be made as it is needed.
- **Coming back.** Whether the dialog can be reopened on a game that
  already has actors, and what it then does to them.

## Accessibility

The kinds are one radio group; the points are text and are each kind's
description. The preview is decoration beside them and holds still
under reduced motion. To be entered in `specs/ACCESSIBILITY.md` when
built.

## Order of building

1. The reverse hints.
2. The tags, the headings and "More abilities" on the Add list.
3. The dialog, the three first scenes and Skip.
4. The questions about the player.
5. The recorded previews.
