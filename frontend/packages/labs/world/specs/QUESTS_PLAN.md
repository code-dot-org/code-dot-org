# The Quest System

BUILT, 2026-12-13, from the user's proposal (kept whole at the
end) and the conversation that followed. Built: the run log, the
validator, the record, the Quests tab, the active quest's strip, rewards,
and the six first quests with what they pay.

Quests are the simple lab's progression. A quest asks the learner to
make their own game do something, watches the game for it, and pays in
variety: stock actors, pictures, animations and effects that are not
offered until earned. Lessons keep their tiles and checks; a lesson
level has no quests.

## Decided

- A quest is judged from the learner's own game: its files as they are
  edited, and what happens while they play it. There is no Check button
  and no scripted play.
- Rewards are variety, not function. What a game needs to work (Coin,
  Key, Ladder, Wall, Lever, Plate, Teleport Pad) is free from the start.
- An unlocked quest stays unlocked. A completed quest stays completed.
  Both belong to the learner, not to one game: a new game does not start
  them over.
- A completed quest lists its steps as plain points. Nothing ticks.
- A step that only reads the code ("a block was created") never earns a
  reward alone. It is followed by a step that needs the thing to happen.
- Quests do not appear in lesson levels. The evidence and the validator
  are written to be usable by a lesson's check later.

## A quest

Data, one entry a quest, beside the lesson catalogues:

```ts
interface Quest {
  id: string;
  title: string;
  says: string; // the description
  unlock: Condition; // judged on the files
  needs: string; // the locked row: "Give something Collects things"
  hidden?: true; // not listed while locked
  roles: Record<string, Condition>;
  steps: Step[];
  reward: UnlockTarget[]; // progression/types: actor, asset, ...
  rewardSays: string; // the dialog: what it is, how to use it
}
```

A **role** is a name for one kind of actor the quest talks about: `the
player`, `the door`. Its condition says which kinds may fill it: wears a
trait, has an ability, is placed in a scene at least N times. Two roles
are never filled by the same kind.

A **step** has a sentence to show and one piece of evidence:

| Evidence | Says                                                                                                                      | Read from       |
| -------- | ------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `has`    | the game has something: a kind filling a role, N placements of it, a background, an ability                               | the files       |
| `block`  | a block exists in the game's code: a type, under a hat or a loop, with its subject and its kind arguments filled by roles | the game's code |
| `ran`    | a block ran, or an event was raised, N times in one play, on actors of the roles named                                    | the run log     |

## The run log

NEW. The engine counts, per play, each rule block that runs and each
event raised, with the kinds of the actors it ran on: `remove actor` on
a Door; `collects` by a Hero of a Coin. Kinds, not single actors, and
counts, not a list: the log is bounded by blocks times kinds.

The sandbox sends the counts to the page as they change, the way action
prompts are sent. A play starts on Run and on Restart; the counts of the
last play are kept until the next begins.

An event is counted as it is delivered (`EventQueue.dispatch`), whoever
raised it: that Collection raised `collects` says the game did something.

A block is counted only where it is a block of the learner's own code,
and in the simple lab that is the game's code: the Main Screen's
workspace, the one workspace shown (the user's call, 2026-12-13). An
actor's own code and a rule's are not the learner's. Collection removing
a coin is not a `remove actor`.

Every file compiles through the same generators, so the generator says
which it is: compiling the Main Screen it writes `(WorldLab.mine(), …)`
around the call, and the engine counts the one call that follows
(`engine/core/learner`). What that call goes on to do is not counted.
The blocks counted are a rule's actions (`Actor.act`, `World.act`),
`add actor` and `remove actor`.

`block` evidence and a `block` unlock read the same one workspace
(`quests/game`). A live reload that keeps the game keeps its counts.

## Judging

A pure function of (quest, files, run log), run on each edit and each
log change.

It tries every way of giving the game's kinds to the quest's roles. Step
N is ticked when some assignment satisfies steps 1 to N together. So a
door that fits step 1 does not fail the quest because another door was
found first, and a later step is never ticked ahead of an earlier one.
Games have few kinds; the search is small.

A step ticked may untick: the block is deleted, or a new play begins.
The quest is completed at the moment every step is ticked at once, and
from then nothing is judged.

`unlock` is the same kind of condition, on the files alone, judged on
each edit. Once true it is recorded and not read again.

Every unlocked quest is judged, the active one or not: a quest never
accepted can complete and offer its reward.

In `src/quests`: `game.ts` reads the files, `judge.ts` judges,
`record.ts` holds what a learner has done, `catalogue.ts` the quests.
`catalogue.test` looks up every trait, block type and run a quest names.

## What is kept

One record a learner, in the browser for now, as lesson progress is
(`progression/progressStore`), versioned the same way: quests unlocked
and when, which of them have been opened (for the "new" tag), the active
quest, quests completed and when, rewards accepted.

Per game, nothing. Ticks are worked out, not stored.

## Rewards

A reward is a list of unlock targets, the lessons' own type; only
`actor` is honored so far. A stock actor that some quest pays is left out
of New actor, of the import dialog and of the "Add a ⟨Ladder⟩" offers
until that quest's reward is accepted (`useQuestHoldsActor`). It is not
shown locked: it is not there. On a level with no quests every stock
actor is offered.
A game that uses a reward and is opened by somebody who has not earned
it draws and runs; only importing it again is withheld.

The stock library has 27 actors and little that is only variety. The
first quests need new stock content to pay with; each names its own
below.

## Interface

A level has quests when its `interface` is `events` and it does not gate
its shelf by lessons; `levelData.quests: false` turns them off.

The tab is a change to the shared packages: `ResourcePanel` (`labs/base`)
takes `extraTabs` and `requestedTab`, and Codebridge's `InfoPanel` passes
them through. A tab that says `first` is drawn above the panel's own. One
that says `holdsInstructions` has the level's instructions drawn at its
top by the panel's own `Instructions`, and the panel then has no
Instructions tab. To be backported to the stack branches that own them.

**The Quests tab**, the first tab. Top to bottom:

0. The level's instructions, as its Instructions tab would draw them. A
   level with quests has no Instructions tab. The empty starter's say
   "Make your game!" and that the learner is free to pick what to make.
1. Completed, reward waiting: "Accept reward".
2. Unlocked, newest first, the unopened marked "New": title,
   description, steps, the reward, and "Accept" (or "Active").
   The reward is named in words with a picture of each under them: a
   stock actor's sprite, a stock effect's still. The pictures are
   decoration, hidden from a screen reader, since the words name each.
3. Locked and not hidden: title, and what it needs.
4. Completed: collapsed to title and the date and time, each opening as
   an accordion to its description, steps and reward.

Hidden quests are not listed until unlocked. The tab carries a badge
while there is an unopened quest or a reward waiting.

Accepting a quest makes it the active one and the one before inactive.
"Accept reward" opens a dialog saying what was earned and how to use
it, and files the quest under Completed.

**The active quest.** BUILT in place of the panel under the gamepad: a
strip under the preview's header, one line: the title, "2 of 4", and
the sentence of the next step. Pressing it opens the step list in
place, over the top of the preview, and pressing again closes it. It is
the same at every width, costs one line, and leaves the gamepad where
it is. The user's panel (bottom right when there is room, a header
button when not) is the alternative.

A step ticking is shown on the strip and the tab at once. Completion
turns the strip into "Quest complete: accept your reward", which opens
the tab.

## Accessibility

- A quest unlocking, a step ticking or unticking, and a quest completing
  are each announced in a polite live region, in words.
- The badge has a text equivalent in the tab's name: "Quests, 1 new".
- Ticked and unticked are an icon and a word, not a color.
- The completed list is disclosure buttons; the reward dialog is a
  dialog with its focus returned.
- A `ran` step needs the game played. A learner who cannot play it has
  no other way to tick one: OPEN.

## The first quests

BUILT, all six (`quests/catalogue`). Each reward is a stock actor new
with its quest: a second look for something the library already has. In
a lesson the same actors come with the tile that gives the first.

| Quest                    | Unlocks when                     | Roles                                                                    | Steps                                                                                                                                                                     | Reward                        |
| ------------------------ | -------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Treasure hunter          | something Collects things        | player (collects), treasure (can be collected)                           | has: 3 treasure placed. ran: event `collects`, player of treasure, 3 times                                                                                                | Ruby, Emerald, Treasure Chest |
| Locked door              | something can be carried         | player (carries), key (can be carried), door (placed, collides, neither) | block: `starts touching` naming player and door. block: `if` under it. block: `spends a` key under the `if`. ran: block `spends a` on player. ran: `remove actor` on door | Silver Key, Gate              |
| Squash                   | something Stomps                 | player (stomps), pest (can be stomped)                                   | has: pest placed. block: `is stomped by` naming pest. block: `remove actor` under it. ran: `remove actor` on pest                                                         | Slime, Beetle                 |
| Secret passage           | something is a switch            | switch, wall (opens with a switch)                                       | has: switch placed. has: wall placed. block: `is switched on` naming switch. ran: event `opens` on wall                                                                   | Stone Plate, Force Field      |
| There and back           | something is a teleport pad      | pad, traveler (uses pads)                                                | has: 2 pads placed. ran: event `sends`, pad of traveler, 2 times                                                                                                          | Portal, Rune Pad              |
| Again and again (hidden) | a `repeat` is in the game's code | none                                                                     | block: `add to the score` under `repeat`. ran: block `add to the score`, 5 times                                                                                          | Star                          |

Changed from the draft:

- Secret passage needs no condition between two roles. A wall opens only
  for a switch on its channel, so `opens` on the wall says it.
- Again and again adds to the score, not an actor: the simple lab has no
  `add actor`. The score's blocks are offered once the game has a score.
- A reward is always a stock actor. There is no effect to give yet.
- A `ran` step names an action by the owner the engine has for it: the
  trait's id for an action on a trait (`Carries`, not `Inventory`), the
  rule's id otherwise. `catalogue.test` looks each up the same way.

## Order of building

1. The run log: counted in the engine, sent to the page.
2. The validator: conditions, roles, steps, the search. Pure, tested.
3. The catalogue, the record, unlocking. Treasure hunter, end to end,
   with no interface but the dev tools.
4. The Quests tab.
5. The active quest's strip.
6. Rewards: the shelf's second granter, the dialog, the new stock
   content.
7. The other first quests.

## OPEN

- **The full lab.** Whether completing every quest opens the full lab
  and its skill tree, and what "every" means once quests are added.
- **The account.** The record is in the browser. A learner who changes
  machines loses it, as with lessons.
- **Lessons.** A lesson's check using `has`, `block` and `ran` in place
  of its own `inspect`.
- **Function as a reward.** Withholding an ability or a rule because it
  overwhelms at the start. Not now.
- **A quest for a game it does not suit.** A side scroller is offered
  "Secret passage" only once it has a switch, so most sort themselves;
  whether a quest also names its kinds of game.
- **Secret passage in a turn-based game.** A plate is pressed by what
  can move and can collide. What steps on the grid is neither, so the
  quest's last step cannot be ticked there with a plate.
- **Words.** Titles, steps and reward text are English in the
  catalogue (`specs/LOCALIZATION.md`).

## The proposal as given

In the 'simple' lab geared toward simpler game types and younger students will have a quest system to provide an adaptive learning experience. There will be stock actors, graphics, effects, and animations that are offered as rewards for completing them.

### Motivation

To promote experimentation and motivate exploration of the content in the lab. When the student adds a pre-built rule or ability, they will unlock relevant quests that ask them to add in some functionality to their game that can be validated. These usually involve extending the ability or rule or applying the ability or rule in ways that demonstrate the depth of that concept. They often will involve adding control sequences or loops in order to accomplish the goals.

### Unlock Condition

Quests are generally locked until an initial prerequisite is performed. Quests might trigger on the addition of a particular ability into the game or from the use of a particular block. The Quests panel will list some of the locked quests and note what they require to unlock and others will just remain hidden and discovered only by truly exploring.

### Validation

Quests involve a validation system that can check that the given game performs certain objectives. Validations come in several varieties:

- Has 1 or more of something: There is something in the game... an actor loaded into the map of a particular kind, a background attached, an ability placed, etc
- An action happened: A particular block was executed in the context of the validation. So, the validation might require that a <remove actor> block was triggered on an actor of a given kind or having a particular ability.
- A block was created: Just that a particular block was registered into the game and it meets the qualifications of the validation. So, an event block for <starts touching> where the subject is the player character (one with the movement ability) and the other is some door object.

We might want several validation steps to coincide. That is, if the first step is to create an actor with some ability, the next step might want an event registered and the object of that event should be that exact same actor, not just some other actor that happens to have a similar shape. The validation steps would, then, register in turn and the validation engine would then need to see if there is _any_ possible entity that satisfies the first step that also validates the next and not just fail the second step coincidentally because of what it chose for the first.

### Rewards

The 'simple' lab will have some stock actors, graphics, animations, and effects hidden behind quests and given as rewards for completing them. We will eventually have some means of remembering per-account which rewards were already handed out so that quests do not have to be re-completed when starting a standalone experience over again.

Completing all quests may unlock the full lab experience and the full lab skill tree.

### Interface

There will be a 'Quests' side bar tab alongside instructions and the ai-tutor that will list the pending and locked quests. Quests have a locked or hidden status until their aforementioned prerequisite is performed. Then they will unlock. Newly unlocked quests will create a notification badge on the quests panel enticing one to open the panel if it is not already. Opening the panel, the newest quest to be unlocked will be at the top with a 'new' tag marked on it. You can then either 'Accept' or simply ignore the quest. If you accept it, it becomes the active quest. Only one quest can be active at a time. If you make one active while having another active, it will make the previously active quest inactive. They can reactivate it by visiting the quest panel again.

The quest panel shows you the title and description of the quest and then the validation requirements. It also shows you the reward for completing the quest.

### Active Quest

The active quest is always shown. When there is enough room, a panel with the active quest is on the bottom right with the preview and gamepad above it. If there is not room, that quest panel is hidden behind a small button in the preview header which will display the quest panel over top the preview of the game that can be dismissed.

### Accepting a reward

When the quest is completed, the quest panel again is highlighted with a notification badge and you can visit the quest in the quest panel to 'Accept Reward' which will complete the quest leaving it in the quest panel at the bottom with a date and time of completion and the information about the quest collapsed in a way that can be expanded as an accordion. Accepting the reward will bring up a dialog describing the reward and how to use it.
