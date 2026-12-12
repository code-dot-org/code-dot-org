# Plan: animations that play over the look, and move any property

STATUS: BUILT, November 2026, all twelve steps; what each left unbuilt is
said under it. Follows
specs/ANIMATION_PLAN.md, and supersedes specs/TWEENS_AS_DATA_PLAN.md.

An actor's animations are named, made in the Actor Editor and played from
code (`play animation ⟨Damage⟩ on ⟨…⟩`). Today an actor plays one at a
time, an animation moves only how the actor is drawn, and it is edited in
a corner of the Look tab. This plan makes an animation a thing an actor
can play over what it already looks like, lets it move a trait's
properties and an effect's settings, and gives it a place to be edited.

## Why

- **One at a time.** Playing Damage on a spinning Coin stops the spin, and
  nothing starts it again. A hit, a flash, a transporter are moments over
  a look, not a new look.
- **Only the drawing.** The tracks are the picture, the drawn offset, scale
  and turn, opacity, and each effect on or off. A trait's own properties
  are a tween's, written elsewhere and played by another block.
- **Nowhere to work.** The row of names, the timeline and the fields sit
  under Looks like, with a still preview that shows no effect.

## When an animation's values apply

An animation sets properties. A rule's logic reads properties and seldom
sets one outright, since a property a rule set would no longer be the
value the actor was given. So an animation's values are applied in a
phase of their own, **`animate`**, the first an actor takes part in: after
`sense` and before `decide`. Every rule's logic then reads what the
animations say this frame, and nothing a rule worked out is overwritten
behind it.

A rule that needs an animation's values to land later in the frame may
name the phase (step 3, with trait tracks). Until one does, `animate` is
where they land.

## Steps

### 1. Play over the look

BUILT, in the engine (`rules/animation`, `core/phases`).

An animation is one of two things when it is played:

- **A look**: it loops, or it is Main, or it says it stays when it ends
  (`ends: 'stay'`). It takes the place of the look that was playing, on
  the properties it has tracks for (step 5), and holds its last key if it
  does not loop.
- **A moment**: anything else. It plays over the look and over other
  moments, sets only the properties it has tracks for, and when it ends
  those go back to what they were. `animation ends` is raised, carrying
  the animation's name.

Under a moment the look keeps playing: a Coin goes on spinning while it
flashes.

- **What goes back.** When the first moment that moves a property starts,
  the property's value is kept. When the last moment moving it ends, the
  value is put back. A look that is still animating that property has
  already written this frame's value, and writes over it.
- **Order in a frame.** Moments that ended are put back; the look sets its
  tracks; the moments still playing set theirs, in the order they were
  played, so the later one wins a property two of them move.
- **Played again.** A moment already playing starts over.
- **`set sprite`** stops the look, as it does now. A moment that was
  moving the picture goes on drawing its own, and when it ends puts back
  the picture `set sprite` gave rather than the one it found. The engine
  tells a `set sprite` by the picture differing from the one the moments
  last drew, so giving the picture a moment is showing is not seen.
- **State.** What is playing over the look, and what goes back, is one
  Appearance property, so it is in the actor's state with the rest.
- **Not in this step.** `animation frame changes` is the look's only; the
  editor's Stay box (step 4); a moment written in the editor already is
  one, since a new animation does not loop.

Found while building:

- **`play animation` asks; it does not write the look.** It used to set
  the animation property, so a moment played before an actor's first
  frame replaced the Main it had not started. A play on a live actor is
  now queued, in the order asked, and the step decides each: a moment
  starts over the look, anything else becomes the look. On a builder, in
  an actor's set-up, it is the look the actor is made with, written
  outright, so the first snapshot still draws its first picture.
- **No stock animation changed.** Every one loops, and Jetpack's Fly and
  Climb loop, so they are looks as before.

In the browser: the starter's coins spin and Jetpack plays, with no page
errors. A moment over a look is seen in tests, a compiled project among
them (`actorAnimationsPlay.test`); nothing in a stock project plays one
yet.

### 2. A tab for animations

An Animations tab in the Actor Editor, beside Look and Blocks: the
animations as a list, a large preview, the timeline. Looks like keeps the
picture; Main is edited on the new tab with the rest.

BUILT. The tab holds the preview at the playhead, the animations' row,
the timeline and the tracks. The Look tab keeps the actor's picture (Main
at its start), Looks like and the way to its pictures. The Animations
tab's preview is 288 pixels across, half as wide again as the Look tab's 192.

### 3. Tracks, added by name

The fixed fields go. "Add track" offers three groups:

- **Look**: picture, offset, scale, turn, opacity.
- **Effects**: each effect on or off, and each of its number knobs.
- **Traits**: the number, vector, color and on/off properties of the
  traits the actor has.

A track is a row: its name, its value at the playhead, a button that keys
it there, and its removal. A trait track sets the property in `animate`;
a rule may name a later phase for its own properties.

BUILT, less the later phase. `TrackList` replaces the fixed fields
(`MomentPanel`, gone): only the tracks an animation has are listed, each
field named for its track, with Key here and Remove beside it. Add track
offers what `animationTracks` works out for the actor, and a new track is
keyed at the playhead with the property's own value.

- **Names in the data.** An effect's knob is `effect:<path>#<knob id>`,
  the id the effect's values are keyed by; a trait's property is
  `trait:<trait id>.<property id>`, the engine's own name for it, which is
  how a placement names one. A test compiles the starter and finds every
  trait track offered to its Player on the running Player.
- **In the engine.** A knob is turned on an effect the actor is wearing,
  and does nothing for one it is not. A moment puts a knob back to what
  the actor had set, or to the effect's own value where it had set none.
  A trait track sets the property, a vector as a vector. A track naming a
  property the actor has not got is left alone.
- **What is offered.** Numbers, vectors and on/off. Not a color (a trait's
  or a knob's), which is held, not blended, until there is a way to blend
  one; not words or a picture property; and not the actor's own position,
  scale or turn, which the drawn offset, scale and turn stand in for.
- **Not built.** A rule naming a later phase for its properties: every
  track is set in `animate`. The preview paints pictures only, and says
  that effects and traits are not shown (step 6).

In the browser: the Coin's Main on the Animations tab, an Opacity track
added from the menu; the Player's menu listing its traits' numbers.

### 4. What happens at the end

A box on each animation but Main: "Stays when it ends". Unticked, it is a
moment and goes back; ticked, it is a look and holds. The engine's half is
step 1's.

BUILT (`AnimationRow`, `setAnimationStays`). The box writes `ends: 'stay'`
on the timeline and takes it off again. A line under it says what playing
the animation will do: play over the look and go back, become the look
and hold, or become the look until another is played. A loop has no end,
so the box is greyed and unticked while Loop is ticked; the timeline
keeps what it said, and the box shows it again when Loop is cleared.

In the browser: a new Hit on the Coin, ticked, then looped.

### 5. Tweens become animations

A first key may say "from wherever it is", and a key may ease to the next
(steady, ease in, ease out, hold). With those an actor's named tweens are
animations: the Tweens list and `play tween` go. `play a tween on ⟨…⟩`,
the statement with a body, stays code.

Every stock tween is a fade that holds where it ends, so each becomes an
animation that stays. As step 1 built it, a look that stays stopped the
look before it: a Coin faded out stopped spinning, which a tween never
did. So a look now takes over only what it moves.

BUILT, in the engine and the editor:

- **A look takes over the properties it has tracks for.** The look before
  it goes on playing the rest, under it. Each property has one look: the
  newest that moves it. A look left with no property is dropped, so a
  picture animation played over Main's pictures stops Main, as before. A
  look under another that ends says `animation ends` and is dropped; what
  it set last stays set.
- **`animation` names the newest look.** `animation frame changes` comes
  from the look setting the picture, whichever that is.
- **Played again**, a look under another becomes the newest and starts
  over; the one it was under goes on under it.
- **`set sprite` stops every look**, not only the newest.
- **Ease.** A key says how it is left for the next: `linear` (said by
  saying nothing), `ease-in`, `ease-out`, `ease-in-out`, the curves a
  tween has, or `hold`, which does not move until the next key.
- **From wherever it is.** A track's first key may be marked `current`.
  When the animation starts, the property's value is kept, and that key
  stands for it. A moment keeps one for itself, apart from what it puts
  back. The key still holds a value, which is what the editor's preview
  uses.
- **In the editor.** With the playhead on a key of a number or a vector,
  the track's row has a second line: "Then moves", unless the key is the
  last, and on the first key "From wherever it is", which disables the
  value's field. Setting a key's value keeps its
  ease and clears `current`.

BUILT, the rest:

- **The stock fades are animations.** The Portrait's Enters and Leaves
  and the Ledge's Give way and Come back: each a staying animation with
  one opacity track, its first key the opacity as it is. The Novel and
  the Ledge play them with `play animation`.
- **The Pad's fades are `play a tween on ⟨object actor⟩`.** They run on
  the traveler, which is another kind, and an animation is its kind's
  own.
- **`play animation` offers other kinds' names** after the file's own, so
  a screen can name a Portrait's Enters. The value is the name alone: the
  engine finds it on the kind of whichever actor it is played on, and
  does nothing for a kind without one. Step 8 narrows this to the target
  kind's names.
- **Deleted**: `ActorData.tweens`, the tween page and its head block, the
  Tweens list, `play tween` and the project's tween registry. The
  engine's tween runtime and `tween finishes` stay, for `play a tween
on`.
- **Given up.** A named tween's destinations were code and could read the
  actor; a key's value is a constant. A named tween could be played on
  any kind; an animation is its kind's. `play a tween on` does both.

In the browser: the Novel's Portrait is unseen until Space and fades in;
Jetpack loads and runs with no page errors.

### 6. A live preview

The preview plays the actor itself, so an effect and a trait's property
show. The painted still cannot draw either.

BUILT (`LivePreview`, `posePaint`, `poseAnimation`). The Animations tab
asks the sandbox for the actor at the playhead, and draws what comes
back.

- **Posed by the engine.** The sandbox makes one actor of the kind in a
  world of its own, as it does for a thumbnail, and `poseAnimation` sets
  what Main says at that time and then what the chosen animation says.
  No step runs. The request rides on the thumbnail request, as a
  placement with a `pose`.
- **What comes back** is the actor's picture, which is its drawing where
  it draws itself, and its look: opacity, its own scale and turn, where
  the picture is drawn against it, and the effects it is wearing with
  their values.
- **Drawn in the lab.** The picture is placed by the look, at rest half
  the box across so that it has room to move. Each worn effect is then
  compiled and run over the result, in order, with the shared preview
  clock, so an effect that moves, moves.
- **Edits need nothing compiled.** The timelines being edited go with
  the request and stand in for the kind's. The project is compiled when
  the editor opens, and again when something other than a timeline
  changes or a track names another effect.
- **One question at a time.** While one is out only the newest playhead
  is kept, so playing does not queue a request a frame. An answer is
  drawn though the playhead has moved on since it was asked, so the
  preview follows a playing animation a few times a second.
- **Before the project has compiled**, and for an actor the sandbox
  cannot pose, the painted still is shown as before.
- **Not shown.** What a rule does with a trait's value, since no rule
  runs; the tab says so under a trait track. A picture parameter of an
  effect reads its test picture. An effect is run over the whole box
  after the picture is placed, where the game runs it on the picture.
- **The box is 288 pixels across**, where the Look tab's is 192; the
  actor at rest fills the same share of it.

In the browser: the Coin's Main with Turn 45 and Opacity 0.5 keyed is
drawn turned and half solid; given the Ripple effect, it ripples.

### 7. Starting points

Add New Animation offers Blank, Flash, Fade out, Fade in, Pop, Shake,
Teleport out, Teleport in, and From a sprite sheet. Each writes tracks to
be edited.

BUILT (`animationTemplates`). Add New Animation is a menu; each row is a
name and a line saying what it does. Choosing one asks for the
animation's name, offered as the template's (numbered where the actor
has one), and writes its tracks.

- **Moments**: Flash (opacity, held between keys), Pop (scale), Shake
  (offset). They put back what they moved.
- **Stay**: Fade out, Fade in, Teleport out, Teleport in. Each opacity
  track starts from the opacity as it is.
- **Blank** moves nothing, as a new animation did before.
- **From a sprite sheet** makes a blank one and opens Add frames. It is
  not offered to an interface actor, which wears no sheet.
- Nothing remembers what an animation started as.

In the browser: Teleport out made on the Coin, with its Scale and
Opacity tracks and Stays ticked.

### 8. Playing it from code

Beside each animation: its `play animation` block, and `when animation
⟨name⟩ ends`. `play animation` in another file offers the target kind's
names.

BUILT (`AnimationBlocks`, `playAnimationOptions`).

`stop animation ⟨name⟩ on ⟨actor⟩` is shown there too (BUILT, December
2026). An animation over the look puts back what it moved, as at its end.
A look stops where it is, with any under it, and the actor stays as drawn.
Neither raises `animation ends`. Plays and stops asked for in one frame are
taken in the order asked.

`reset animation ⟨name⟩ on ⟨actor⟩` is the third (BUILT, December 2026).
It stops the animation where it is playing and puts each property it has a
track for back to what it was when the animation last started. This holds
for one over the look, for a look still playing, and for a look that ended
and stayed, even after another look has taken its place. Rules:

- A property another animation is moving at the time is left to that one.
- A look taken off this way gives the look under it back, still playing.
- The value put back is the one the animation found. A value set since by
  a block is lost.
- Main is not remembered, since an actor is made playing it. A reset of
  Main stops it and puts nothing back.
- It raises no `animation ends`.

What each look found is kept on the actor by the look's name
(`rules/animation`, `BeganProperty`) until it is reset or played again. A
rename of the animation rewrites all three blocks.

- **Under the chosen animation**, the two blocks drawn by
  `progression/BlockPreview`: `play animation ⟨name⟩ on ⟨this actor⟩`,
  and, for one that does not loop, `when ⟨this actor⟩ animation ends`,
  with a line saying its event value is the name of the animation that
  ended. They are pictures, read and not dragged.
- **There is no `when animation ⟨name⟩ ends` block.** `animation ends` is
  one event for every animation, and a handler compares its value.
- **`play animation` offers the target kind's animations** where the
  blocks say which kind the ACTOR socket holds: `this actor`, `subject
actor` and `object actor` by where they sit (`actorAbout`), and a block
  that names a kind in a field, such as `the ⟨Portrait⟩`. What the kind
  acts like has is offered after its own. Where nothing says, or the kind
  has none, every kind's are offered, as since step 5.
- **A name the target has lost is still shown** on the block that chose
  it, and playing it does nothing.

### 9. Units, and one bug

Scale and opacity in percent and turn in degrees, as the effects' knobs
are. Confirming a new animation's name with Enter opens the dialog again.

BUILT.

- **Units.** A track says its unit (`AnimationTrack.unit`). Scale and
  Opacity are shown and typed as percents, "Scale (%)" and "Opacity
  (%)"; the timeline still holds a share of one. Turn, a knob of type
  `angle` and a trait's `angle` are labelled "(°)".
- **The bug.** The lab's dialogs confirm on Enter from a listener on the
  document, which let the key's own action through. The dialog closed,
  focus went back to Add New Animation, and the key pressed that. The
  listener now prevents the key's action (`labs/base`,
  `useKeyboardTrap`), for every dialog of the lab.

### 10. One field for a property, and the panel knows its tracks

The panel's field for a property and a track's field for it are the same
control. The panel says which animations move a property, and adds a
track for one.

BUILT (`TrackList`, `TrackLink`).

- **Two meanings, two places.** The panel's field is what the actor
  starts with. A track's field is what the property is at the playhead
  while the animation plays. Neither changes meaning with the tab that
  is open.
- **One control.** A track's value is edited by `ValueField`, the
  panel's: a slider and a number for one with bounds, the dial for a
  trait's angle or vector, two numbers for a point and for Offset. Turn
  stays a number, since a turn may pass 360 degrees. A dial holds 0 to
  360, so a keyed angle turns the way the numbers run.
- **Named as the panel names it.** A track's field has the property's
  name, with the effect or trait it is a part of. A timeline lane
  has the short name; an effect's on and off has the effect's.
- **A first key starts at what the actor starts with**: the value its
  panel shows, where the actor sets one, and not the trait's or the
  effect's own.
- **"From wherever it is"** shows the value the actor starts with,
  greyed, and says so under the name.
- **Under a panel field**, for a trait's property, an effect's Enabled
  and an effect's number: a button for each animation that has a track
  for it ("Fade out moves this"), which opens that animation and puts
  focus on the track. Where Main is one, a line says Main plays from the
  start and its value replaces the panel's.
- **Animate in ⟨name⟩**, under the same fields while an animation is open
  on the Animations tab: adds the track with a key at the playhead.
- **Not built.** A track for an actor's own property (Self), which the
  engine has no name for.

### 11. Tracks are added from the panel

Add track and its menu go. Every property an animation may move has a
field in the panel, and the panel is where a track is added.

BUILT (`LookGroup`, `rules/animation`).

- **A Look group** heads the panel's Properties, for every actor that is
  drawn: Opacity, Drawn offset, Drawn scale and Drawn turn, each a field
  for what the actor starts with, and Picture, which is chosen on the
  Look tab and has no field. Each has Animate under it while an animation
  is open, and names the animations that move it.
- **Drawn, by name.** The tracks Offset, Scale and Turn are called Drawn
  offset, Drawn scale and Drawn turn, as their properties are. They move
  the picture against the actor; the actor's own position, scale and
  turn, which rules move and collisions read, are other properties.
- **A block may set them.** The drawn offset, scale and turn were for an
  animation alone to set. They now have `set` blocks beside their `get`
  blocks, an actor may start with them, and the Scene Editor offers them
  for a placement, as it offers opacity.
- **Add track is gone.** An animation with no tracks says to find the
  property in the panel. An effect's tracks are under the panel's
  Effects; an effect the actor does not wear is added there first.

### 12. A track is one line, and the actor's values are kept

BUILT (`TrackList`, `AnimationTimeline`, `lookProperties`,
`animationTemplates`, `rules/animation`).

- **One line a track.** A track's row is its name, its value and its two
  buttons, with a rule between rows and no box. The effect or trait it is
  a part of is under the name, and so is what is said of a value that is
  not keyed here. The field has no label of its own to see. The list is
  as wide as the timeline.
- **A key's options are a second line**, while the playhead is on a key
  of a number or a vector: "From wherever it is" on the first key, "Then
  moves" on any key but the last.
- **A starting point is made for the actor.** Each is written for an
  actor drawn plainly. Added to an actor, its opacity and drawn scale
  are taken as shares of what the actor starts with, and its drawn
  offset and turn are counted from the actor's. Pop on an actor drawn at
  150 percent swells from 150 to 195.
- **A value set while a moment plays is kept.** A moment puts back what
  it found when it began. Where a `set` block gives one of its
  properties another value meanwhile, that value is what it puts back.
  This was so for the picture alone. It is told by the property no
  longer holding what the moments last left there, so a rule that moves
  the property every tick is taken for a `set`, and the moment ends at
  the rule's value.
- **The names line up.** A track's name is one width on its lane and on
  its row, so a row reads on from its lane.
- **A point's boxes are marked X and Y** in a row, beside each box.
- **Add New Animation ends the list** of animations, so the chosen
  animation's settings, timeline and tracks follow one another.
- **A percent is the property's own unit.** Opacity and drawn scale say
  `unit: 'percent'` where they are declared (`rules/animation`), and the
  Scene Editor shows and takes them as a percent, as the Actor Editor
  does. A block still takes and gives the number: 1 is 100 percent.
- **Drawn offset is a point**, not a vector: two numbers in the Scene
  Editor, as in the Actor Editor, and no dial.
- **One list of the look's properties** (`lookProperties`) is what the
  panel's Look group, the Look tracks and the lane names are made from.
- **Not built.** The preview is as tall as before. Not seen in a
  browser: the lined-up names, the X and Y marks, where Add New
  Animation sits, and the Scene Editor's percent fields.

## Order

1, then 2 and 3 together, then 4, then 5. Steps 6 to 12 stand alone.
