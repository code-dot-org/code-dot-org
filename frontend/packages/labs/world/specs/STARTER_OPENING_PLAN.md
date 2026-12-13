# The starter's opening

PROPOSED, 2026-12-12, from a conversation with the user. Nothing is built.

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

| Kind          | Question                 | Yes gives                     |
| ------------- | ------------------------ | ----------------------------- |
| All           | Does it collect things?  | Collects things               |
| All           | Can it be hurt?          | Has health                    |
| Top down      | (movement, not asked)    | Moves with the arrow keys     |
| Side scroller | Does it jump?            | Walks and jumps; no: see OPEN |
| Side scroller | Does it climb ladders?   | Climbs ladders                |
| Side scroller | Does it stomp on things? | Stomps                        |
| Turn-based    | (movement, not asked)    | Moves a square at a time      |
| Turn-based    | Can it push things?      | see OPEN                      |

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

| Ability                                                                                                                                                                                                                   | Suits |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Moves with the arrow keys                                                                                                                                                                                                 | T     |
| Walks and jumps, Falls, Has gravity                                                                                                                                                                                       | S     |
| Climbs ladders, Is a ladder, Stops at the sides                                                                                                                                                                           | S     |
| Walks its platform, Hops, Flies after                                                                                                                                                                                     | S     |
| Stomps, Can be stomped                                                                                                                                                                                                    | S     |
| Moves a square at a time, Fills its square                                                                                                                                                                                | G     |
| Can be pushed, Steps toward                                                                                                                                                                                               | G     |
| Wanders a square at a time, Paces a square at a time                                                                                                                                                                      | G     |
| Wanders about, Chases, Goes back home, Runs from                                                                                                                                                                          | T     |
| Hunts when near                                                                                                                                                                                                           | T S   |
| Walks back and forth, Turns round at walls                                                                                                                                                                                | T S   |
| Is a wall or a floor, Shoots, Is knocked back when hurt                                                                                                                                                                   | T S   |
| Everything else (collecting, the bag, levers, plates, switched walls, teleport pads, health, hurting, leaving behind, disappearing, saying, the camera's, the HUD's, the endings, button prompts, Stays inside the scene) | T S G |

## OPEN

- **Where the choice is kept.** It could be read back from the project
  (gravity means side scroller, an actor that moves by squares means
  turn-based). Skip argues for storing it: after Skip nothing is to be
  demoted, whatever is added later. No place for it is chosen yet.
- **The previews.** Rule demos are recorded strips 96 pixels square
  (`specs/RULE_DEMOS.md`). A large preview needs either a larger
  recording of a small game per kind, made by the same recorder, or a
  live game in the dialog. Proposed: the larger recording.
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
