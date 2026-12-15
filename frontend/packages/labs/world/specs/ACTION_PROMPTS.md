# Button prompts

BUILT, 2026-12-12, from a conversation with the user.

When pressing the action key would do something (a lever the player
touches, a pad whose center they stand on), the game says so twice:

- **In the game**, a keycap with the key's label ("E") above the thing
  the key would act on. It appears once the player has stood still for
  a second, fading in over a quarter second, and goes the frame the
  offer does. Once shown it stays while the offer does, however the
  player moves: the delay keeps a prompt from flickering over a pad
  walked across, not from a player shuffling on a lever.
- **On the gamepad** under the preview, the Action button (the orange
  circle) glows at once, and its name gains ", ready". With reduced
  motion it glows without pulsing.

## Offers

A rule that answers the action key says, each frame it is true, what a
press would act on: `⟨this actor⟩ can use the action key on ⟨lever⟩`
(`world_offer_action`, in the Engine drawer; `World.offerAction`).
The world forgets every offer at the start of each tick, so one that
stops being true, or a paused world, offers nothing. Nothing about the
prompt is specific to a lever or a pad: anything that answers the key
and says so is prompted for.

- **Flips Switches** offers each key-worked switch its wearer touches,
  when the wearer can be reached (no dialog in front).
- **Uses Pads on the Action Key** offers the pad whose center its wearer
  touches, when `use the pad` would go: not mid-trip, and with another
  pad on the channel. The pad a traveler has just arrived at offers
  too: a press there goes straight back. Only a traveler that takes
  any pad it touches must step off first, which is what stops it
  leaving, landing and leaving again.

Both offer in `settle`, after contacts are known for the frame.

## Where the prompt is drawn

The driver (`runtime/driver/PhaserBinding`) draws the keycap in the
container of the actor it is over, so it moves, scrolls and is viewed
as that actor is. The timing is a pure module
(`runtime/driver/actionPrompts`). The label is Input's `action key`,
read by the ids in `INPUT_SETTINGS`; a test reads them from the real
rule, since a wrong id is silent.

The sandbox tells the page when the world goes from offering nothing to
offering something and back (`FromPreviewMessage.OFFERING`), which is
what lights the gamepad.

## Turning it off

The prompt is drawn in the learner's game, so it is the game's to turn
off: Input's `shows button prompts`, true unless set. On the starter
game card it is the ability "Hides button prompts", offered once
something uses the action key. Hidden, the gamepad still glows; it is
outside the game.

## Hints

BUILT, 2026-12-15. `show ⟨Key⟩ over ⟨Door⟩` draws a kind's picture in the
prompt's box, over an actor, for two seconds (`World.showHint`). Unlike an
offer it is a learner's block, run once by a handler, so it lasts rather
than being said every frame; showing it again keeps it up. It appears at
once, fading in and out over a quarter second: a hint answers something the
player did, a bump into a locked door, and a wait would read as no answer.

The picture is the kind's own, from one unplaced actor of it made once
(`World.sampleOf`), so a key in a bag still has a picture. The block imports
the kind for the same reason. A hint over an actor with a prompt sits above
the prompt. In the simple lab it is in the Do drawer, and a locked door is

    when ⟨bumped⟩ is bumped by ⟨what bumped it⟩
      if ⟨what bumped it⟩ has a ⟨Key⟩?
        ⟨what bumped it⟩ spends a ⟨Key⟩
        remove ⟨bumped⟩
      else
        show ⟨Key⟩ over ⟨bumped⟩

## Not done

- The jump key gets no prompt; jumping is always available.
- The keycap is drawn in the driver's sans-serif, not the game's theme.
