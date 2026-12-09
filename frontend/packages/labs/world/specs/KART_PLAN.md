# Plan: Kart as a kart racer

STATUS: BUILT, December 2026, and seen working in the browser.

Kart (`fixtures/kart.ts`) tips its track back with a layer effect,
Perspective, and steers the view by turning that effect's `heading` knob.
It drives with Arrow Drive and Drag, which is a ship with grip; it draws its
obstacles flat on the tipped track, and its kart is a ship sprite on the Main
Screen that knows nothing of what the driver does. This plan makes it drive,
look and react like a kart racer of the 16-bit period: a road seen from just
behind and above the kart, coins and spikes that stand up out of it, and a
kart that leans, hops, drifts and spins.

Kart is here to stress the lab's design, so it gets no engine feature of its
own. The engine gains two things any 2D game wants, and the rest is built
from effects, rules and blocks as a learner has them.

## What exists

- **The floor.** Perspective reads each screen row from further up the
  track the nearer the row is to the horizon (`perspectiveEffect`). The
  projection lives in an effect graph, which the engine cannot read.
- **A camera has no rotation.** It is a position and a zoom
  (`core/Camera`). Kart turns its view inside the effect instead.
- **No draw order.** Everything in a layer is drawn in list order. Nothing
  can put a near coin in front of a far one.
- **Collisions are per layer.**
- **Driving.** Arrow Drive: turn rate fixed, thrust adds without limit,
  `grip` pulls velocity toward the nose. Drag slows it. A kart turns at no
  speed, never reaches a top speed, and cannot drift.

## The engine: two general additions

### 1. A camera's rotation

A camera's pose gains `rotation`, in degrees, as an actor's: the way its
top points. The view is drawn turned the other way about the point the
camera looks at, at every layer depth. `rotation of ⟨camera⟩` and its
setter are the actor's own blocks, as `position` is. The pointer is mapped
back through it.

Camera Follow gains `turns with the actor`, off by default: the camera
takes the followed actor's rotation each frame.

### 2. A layer's draw order

A layer says how its actors are ordered: `list`, as now, or `view`, in which
an actor lower in the view is drawn in front of one higher up. `view` is
measured down the screen, so it holds under a turned camera. It is a field of
the World's layer list beside `depth`, and a choice in the layer's inspector.
A top-down game uses it to walk behind a tree.

## Kart, from the pieces

### 3. Standing pictures

The track's coins and spikes stay on the Track layer, where they collide
and are collected, and are not drawn (opacity 0). Its walls are drawn there,
flat: a wall reads better tipped back with the road than standing. Each of
the others makes a
second actor when it is created, its picture, on a Standing layer in front
of the track whose order is `view`.

A rule, **Stands on a Floor** (`scripts/rules/floor.mjs`), places a
picture each frame. Given the actor it stands for and the actor the view is
seen from, it works out where that spot on the ground is drawn by
Perspective, and sets the picture's position, scale and rotation to stand
upright there. Past the floor's far edge, or behind the view, it is hidden. When
what it stands for is gone, it removes itself.

The rule repeats Perspective's arithmetic in blocks, with the same four
numbers (`horizon`, `spread`, `reach`, `base`) and the layer's depth. The
two must be kept in step by hand; that is the cost this plan is here to
measure.

The kart is a picture too, standing for the Driver, so a spike nearer than
the kart is drawn over it.

### 4. Kart Drive, a stock rule

`Drives Like a Kart`, in the rule DSL (`scripts/rules/kart.mjs`):

- **Up accelerates** toward a top speed, **down brakes** and then reverses
  slowly, and letting go rolls to a stop.
- **Steering scales with speed**: no turning at a standstill, full turn
  rate from a fraction of top speed up.
- **Traction**: grip pulls the velocity toward the nose, as Arrow Drive's
  does, so a kart at speed slides a little through a turn.
- **Drift**: holding space while turning hops, lowers grip and tightens
  the turn; holding it charges a boost, and letting go spends it as a burst
  of speed. Events: `starts drifting`, `boosts`.

Arrow Drive and Drag stay as they are; a ship still wants them.

### 5. The kart, from behind

A stock sheet, `kartBack`, drawn in `scripts/generate-sprites.mjs`: the
back of a kart with its driver, in five frames: straight, leaning left and
right a little and a lot.

### 6. Reactions

In the kart picture's own code, so a learner can read and change them:

- leans with the arrow keys;
- hops when a drift starts, and flashes as its boost charges (`set ⟨knob⟩
of effect`, taught by `look/knob`);
- is thrown side to side when the Driver hits a spike.

## Not in this plan

- **A floor the engine knows.** A camera tilt with actors that stand up
  would replace steps 3's rule and second actors. Held back until the
  pieces above have been tried.
- **Off-road.** Slower off the road needs the road to be something an
  actor can ask about.

## Order of work

1. Camera rotation, and Camera Follow's `turns with the actor`. Kart's
   `heading` knob and its timer go.
2. The layer draw order.
3. Stands on a Floor, and Kart's coins and spikes standing.
4. Kart Drive.
5. The `kartBack` sheet, the kart as a picture, and its reactions.

Each step is checked in the browser on Kart.

## As built

- **Camera rotation.** `Camera.rotation`, answered for Space's `rotation`
  by key as `position` is, so the actor's own getter and setter work on a
  camera. `core/Camera.seenAt` is the point a camera shows at an offset from
  its window's middle, and maps the pointer. The driver turns Phaser's
  camera the other way (`PhaserBinding`), and a layer's effects are applied
  after the turn, so Perspective needs no heading of its own.
- **A stored camera's rotation.** A Viewport's camera inspector has a
  Rotation field beside Zoom, kept on the placement (`camera.rotation`, 0
  said by saying none) and compiled into `setViewportCamera`. The map
  editor's stage draws the map a Viewport holds turned back by it.
- **Camera Follow.** `turns with the actor`, set in the `aim` step with no
  easing: the pose has a goal for where it looks and none for its turn.
- **Kart.** The effect's `heading` knob, its rotate node and the Driver's
  timer are gone.

- **Kart Drive** (`scripts/rules/kart.mjs`), a stock rule beside Arrow
  Drive, whose `how fast … is going forward` it uses. It keeps one speed,
  along the nose, and moves it toward what the pedals ask at that pedal's
  rate. The rest of the velocity is the slide; grip takes a share each
  frame and turns it into forward speed at the same total speed, so a turn
  or a drift neither costs speed nor adds any. Eating the slide stalled the
  kart in a long turn; adding it to the forward speed as it was sped the
  kart up through every turn, without limit. `speed`,
  `drifting` and `charge` are readable; `starts drifting` and `boosts` are
  events. Its lesson is `motion/drag`'s, which now unlocks both.
- **The kart.** `kartBack`, a stock sheet of five poses
  (`scripts/generate-sprites.mjs`). The Kart is a picture standing for the
  Driver, half again the floor's size. It has no step. Its five poses are
  looks, Main among them; it takes keyboard input, and when the left or
  right arrow goes down or comes up it plays the look for the arrow held,
  further over while the Driver is `drifting`. Two more animations play
  over the look: Hop moves `lift` up and back, and Shake throws it between
  the two hard poses for 0.8 seconds. The Driver plays Hop when it starts
  drifting and Shake on a spike. Its glow is not an animation: the Driver
  sets the brightness knob of an effect the Kart wears from its own
  `charge`, in a handler of `charge changes`. The Main Screen no longer holds a
  kart.
- **`stops drifting`**, an event of Kart Drive, raised when a drift ends
  whether or not it earned a boost.
- **`charge changes`**, an event of Kart Drive, raised on each frame its
  `charge` differs from the frame before. A rule's step raises it so that
  no actor needs a step of its own to watch the value.
- **`stop animation ⟨name⟩ on ⟨actor⟩`** (`rules/animation.stopAnimation`),
  beside `play animation` and unlocked with it. One playing over the look
  puts back what it moved, as at its end; a look stops where it is, with
  any under it. Neither raises `animation ends`. Plays and stops asked for
  in one frame are taken in the order asked.
- **`lift`** on Stands on a Floor: how far above its spot a picture is
  drawn.
- **Stands on a Floor** (`scripts/rules/floor.mjs`) is written in the rule
  DSL and generated with the stock rules, but is Kart's own file and not on
  the shelf: it means nothing without that project's effect. One step, in
  `react`: after everything has moved and before the camera aims. Its
  numbers default to Perspective's. `how far` is readable; `size` scales
  the picture; `fades from` and `gone by` repeat the effect's far edge.
- **The sky.** `skyline`, a stock picture eight cells wide that holds the
  same scene twice, is the sprite of a Sky actor that the track map places
  on a `sky` layer behind the track. Its rule, Is a Sky
  (`scripts/rules/sky.mjs`), is Kart's own like Stands on a Floor, and is
  not on the shelf. Each frame it takes the Driver's position and rotation,
  which leaves it still and level under a camera that follows and turns
  with the Driver, and slides across the view by the Driver's rotation,
  wrapped to half a loop either way. `reaches` is how far down the view it
  is scaled to cover, `loops` how many copies of the scene the picture
  holds, `loops per turn` how many pass in a whole turn. The map owns it: a
  Viewport holding another map shows that map's sky, or none. The engine
  has no code for it.
- **The far edge.** Perspective drew far rows fading to nothing from 3.5 to
  5 times the bottom row's distance, to hide where the drawn layer runs
  out. Over a sky that read as a dark band. It now cuts off between 4.95
  and 5, a level line 0.44 of the way down the view, and the sky reaches
  down to it. The track map's background color is the sky's near hills,
  for where the map itself ends short of that line.
- **The coin count.** A Label on the Main Screen, over the Viewport. The
  Driver sets its text to the number of coins it holds each time it
  collects one.
- **Kart's pictures.** Coin and Spike are at opacity 0 and each, when
  created, adds a Coin Picture or Spike Picture, moves it to the
  Standing layer and tells it what it stands for and that it is seen from
  the Driver. The Standing layer's order is `view`.
- **A removed actor is in no space.** A property went on holding a coin
  after it was collected, and `any actors in` it said yes. `in this space`
  now leaves a removed actor out, which is how the rule knows to go.
- **What it cost.** No engine code for floors. The projection is written
  twice, in the effect's graph and in the rule, with five numbers to keep
  equal by hand; each thing on the track is two actors and two kinds; and a
  picture's place in the World is a number that means nothing there.
- **Layer order.** `Layer.order`, `list` or `view`, from `defineLayer` and
  the World's layer list, with a checkbox in the layer's inspector. On a
  `view` layer `renderSnapshot` gives each actor without a parent an
  `order`: how far down the view its foot is, its place plus half its drawn
  height (`core/Layer.downTheView`), through the first Viewport's camera.
  The driver turns that into a depth inside the layer and sorts it. A change
  of order is patched into a running game (`World.setLayerOrder`).

OPEN:

- A spin was planned for a spike. The rule sets a picture's rotation each
  frame, so the Kart is thrown between two poses instead.
- An animation over the look cannot hold its last key until stopped, and a
  look that stays cannot be told to put back what it moved. A glow held
  for as long as a drift lasts is therefore a knob set from an event, not
  an animation.
- The lean is chosen in six handlers that hold the same blocks: four of the
  Kart's for the arrows, two of the Driver's for a drift.
- Kart Drive has no lesson of its own.
- Kart's walls stop nothing: a kart drives through them, as before.
- A picture is placed from the Driver's pose, not the camera's: a camera
  that eases or is confined would part them.
- A value still holds an actor after it is removed; only `in this space`
  leaves it out.
- The sky reads the Driver's rotation, as a standing picture does: a camera
  that eases its turn would tilt it.
- The sky is not at the layer's depth of 1 by any rule of its own; a `sky`
  layer given another depth would scroll it.
- A `view` layer is sorted the frame after an actor moves.
- The map editor's stage orders a `view` layer by each placement's place,
  not its foot.
- An actor carried by a parent is drawn with its parent, in list order.
- A turned camera shows past the corners of what a `Confined to the Map`
  camera keeps in view, and past a backdrop sized to the unturned view.

## Accessibility

A picture is announced as any actor is, so a screen reader is told of each
coin twice. Noted in ACCESSIBILITY.md when built.
