# The Quest System

PROPOSED, 2026-12-13. The user's text, as given. Nothing is built.

In the 'simple' lab geared toward simpler game types and younger students will have a quest system to provide an adaptive learning experience. There will be stock actors, graphics, effects, and animations that are offered as rewards for completing them.

## Motivation

To promote experimentation and motivate exploration of the content in the lab. When the student adds a pre-built rule or ability, they will unlock relevant quests that ask them to add in some functionality to their game that can be validated. These usually involve extending the ability or rule or applying the ability or rule in ways that demonstrate the depth of that concept. They often will involve adding control sequences or loops in order to accomplish the goals.

## Unlock Condition

Quests are generally locked until an initial prerequisite is performed. Quests might trigger on the addition of a particular ability into the game or from the use of a particular block. The Quests panel will list some of the locked quests and note what they require to unlock and others will just remain hidden and discovered only by truly exploring.

## Validation

Quests involve a validation system that can check that the given game performs certain objectives. Validations come in several varieties:

* Has 1 or more of something: There is something in the game... an actor loaded into the map of a particular kind, a background attached, an ability placed, etc
* An action happened: A particular block was executed in the context of the validation. So, the validation might require that a <remove actor> block was triggered on an actor of a given kind or having a particular ability.
* A block was created: Just that a particular block was registered into the game and it meets the qualifications of the validation. So, an event block for <starts touching> where the subject is the player character (one with the movement ability) and the other is some door object.

We might want several validation steps to coincide. That is, if the first step is to create an actor with some ability, the next step might want an event registered and the object of that event should be that exact same actor, not just some other actor that happens to have a similar shape. The validation steps would, then, register in turn and the validation engine would then need to see if there is *any* possible entity that satisfies the first step that also validates the next and not just fail the second step coincidentally because of what it chose for the first.

## Rewards

The 'simple' lab will have some stock actors, graphics, animations, and effects hidden behind quests and given as rewards for completing them. We will eventually have some means of remembering per-account which rewards were already handed out so that quests do not have to be re-completed when starting a standalone experience over again.

Completing all quests may unlock the full lab experience and the full lab skill tree.

## Interface

There will be a 'Quests' side bar tab alongside instructions and the ai-tutor that will list the pending and locked quests. Quests have a locked or hidden status until their aforementioned prerequisite is performed. Then they will unlock. Newly unlocked quests will create a notification badge on the quests panel enticing one to open the panel if it is not already. Opening the panel, the newest quest to be unlocked will be at the top with a 'new' tag marked on it. You can then either 'Accept' or simply ignore the quest. If you accept it, it becomes the active quest. Only one quest can be active at a time. If you make one active while having another active, it will make the previously active quest inactive. They can reactivate it by visiting the quest panel again.

The quest panel shows you the title and description of the quest and then the validation requirements. It also shows you the reward for completing the quest.

## Active Quest

The active quest is always shown. When there is enough room, a panel with the active quest is on the bottom right with the preview and gamepad above it. If there is not room, that quest panel is hidden behind a small button in the preview header which will display the quest panel over top the preview of the game that can be dismissed.

## Accepting a reward

When the quest is completed, the quest panel again is highlighted with a notification badge and you can visit the quest in the quest panel to 'Accept Reward' which will complete the quest leaving it in the quest panel at the bottom with a date and time of completion and the information about the quest collapsed in a way that can be expanded as an accordion. Accepting the reward will bring up a dialog describing the reward and how to use it.
