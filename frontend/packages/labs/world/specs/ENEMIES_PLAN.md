# Plan: enemy behaviors

BUILT, 2026-12-12, from a conversation with the user: "let's do it all".
Each step was built and committed on its own.

What an enemy does is a trait, as everything an actor does is. The library
had most of the basics and the starter card offered two of them; the gaps
were specific to each kind of game.

## What existed

- Patrols: walks a beat, turning back on a timer.
- Turning: goes the way it faces, and turns when something stops it.
- Steering: Chases and Flees, straight at or away from somebody; Chases
  has a `keep distance`, so a shooter can hold a range.
- Path: Finds a Way round walls.
- Prowling: a platformer's hunter, choosing at each landing and ladder.
- Flapping: flutters toward somebody, then glides at where they were.
- Zaps and Spawner: something sent on a cooldown, or on a quickening beat.
- Health: Has Health, Deals Damage. Expires.
- Turns and Grid: Takes a Turn; Steps on the Grid, Can Be Pushed; Solid, from
  its own rule (specs/COLLISION.md), which is what a step cannot enter.

## Steps

### 1. What exists, on the starter card

BUILT. The card offers Turns round at walls (`turns-at-walls`, new as a
row), Runs from ⟨whom⟩ (`flees`, new as a row, asked and written as a
chase is), Hunts ⟨whom⟩ when near (`prowls`), Flies after ⟨whom⟩ (`flaps`)
and Shoots ⟨what⟩ (`shoots-at`). The prowler's row names Prowls alone: the
trait requires being pulled down and climbing, and naming them as well
left an actor falling after the row was taken away. Finds a Way is not on
the card: its row is on no shelf yet.

### 2. Platformer: turning at ledges, being stomped, hopping

BUILT.

- **Turns at Ledges**, in Turning, requiring Turns When It Hits Something
  and Affected by Gravity. Standing, it asks whether any Acts as Ground
  holds the place just past its leading edge and just under its feet, and
  turns by its `turn by` when none does. Turning now needs Gravity. On the
  card: Walks its platform (`turns-at-ledges`).
- **Stomps** and **Can Be Stomped**, in Stomping, a rule of their own
  since 2026-12-15 so that a game that only collects does not carry them:
  a pair, as Collects
  and Can Be Collected are, so that a crate falling on an enemy is a stomp
  only if the crate is given Stomps. When something that stomps arrives
  on a thing that can be stomped, its feet above that thing's middle, the
  rule raises `is stomped by ⟨who⟩` on the one and `stomps ⟨what⟩` on the
  other, once for the landing, and sends the stomper up. It is a reaction
  to the stomped thing's own `starts touching`: built first as a step, it
  read contacts in the phase that works them out, and in the browser it
  missed landings, since steps within a phase run in no set order.
  - **It only says so** (the user's call, 2026-12-12). No health is taken
    and nothing is removed: what a stomp means is a handler's, so an enemy
    may be hurt by it, angered by it, or unmoved until a condition is met.
  - **The bounce is two numbers multiplied**: the stomper's `stomp bounce`
    (none, low, medium, high) and the stomped thing's `springiness` (none,
    normal, extra). A hero bounces; a rock with no bounce lands with its
    weight; a springy thing sends a stomper higher. No bounce is no push
    at all. A general weight was considered and left out, as more than a
    starter level should have to explain.
  - **Health knows nothing of it** (since 2026-12-15). Health keeps on
    each actor with health what it is `spared this frame`, filled by
    `is spared from ⟨source⟩ this frame` and emptied by its own damage
    check. Stomping's step, in `settle` before Health's in `react`,
    spares a stomper from what it is on top of, on every frame it stays
    there; walked into from the side, the thing still hurts. A shield or
    a learner's code spares the same way. Stomping requires Health.
  - On the card: Stomps (`stomps`, Bounce) and Can be stomped
    (`can-be-stomped`, Springy). Both events are simple blocks.
- **Hops**, in Jumping, requiring Jumps: jumps on a beat of its own,
  `hops every` seconds. On the card: Hops (`hops`).

### 3. Top-down: noticing, wandering, going home

BUILT, in Steering.

- **A sight range on Chases.** `sight range`, in pixels, nothing meaning
  from anywhere (anywhere, near, far). Out of sight a chaser does not
  chase, and leaves its velocity for whatever else moves it. Coming into
  sight raises `notices ⟨whom⟩` and going out of it `loses sight of
⟨whom⟩`, each once, and on losing sight it stops where it is rather than
  gliding on. `chasing`, read-only, says which. On the card it is a
  setting of Chases, Sees.
- **Wanders**, which requires Can Collide so that a wall stops it (found
  in the browser: without, a Gem wandered out of the room). Holds a way for `changes way every` seconds and then picks
  another, any way at all or, with `wanders up and down` off, left or
  right. It decides in `decide` and a chase pushes in `push`, so something
  that wanders and chases wanders until it notices its quarry and again
  after it loses sight. On the card: Wanders about (`wanders`, Speed).
- **Goes Home.** Remembers where it was the first frame, and when it is
  not giving chase goes back there and stands. Not for something that
  also wanders: both decide a velocity, and one wins. On the card: Goes
  back home (`goes-home`).
- **Keeping a distance** was there already, as Chases' `keep distance`.

NOT BUILT: noticing as a trait of its own, for a guard that watches and
does not chase. The events are Chases', so a watcher today is a chaser
with a chase speed of nothing.

### 4. Turn-based: a rule for what a turn is spent on

BUILT.

- **Turn Moves**, a new stock rule that needs Grid and Turns. Its own,
  because neither of those needs the other: a Sokoban has a grid and no
  turns, and putting these traits in either would make every project
  that held one hold both. Unlocked with Turns.
- **Steps Toward** (an actor, `steps toward`), **Wanders on the Grid** and
  **Walks a Beat on the Grid** (`beat across`, `beat down`). Each is a
  reaction to `takes its turn` and steps with Grid's own `step`; the beat
  turns back on `is blocked`, the turn that found the way shut being spent
  finding it. Each requires Steps on the Grid, Takes a Turn and Fills a
  Tile, so an enemy is bumped into rather than walked through.
- **A step moves the picture, then the actor** (BUILT). For the length
  of a step the actor stays on the square it left and its drawn offset
  glides to the next; on the deadline the position moves a whole square
  and the offset returns to zero. Its box is never between squares. A
  filler's target square is taken from the step's start. Steps on the
  Grid requires Appearance. Camera Follow adds the followed actor's
  drawn offset, so the view glides with the picture. OPEN: an animation
  moment that moves the drawn offset fights a step for it.
- **Slides on the Grid** (BUILT), Grid's, `grid-slides`. On arrival a
  slider begins another step the same way while the next square is free,
  pushing nothing. `finishes a step` is raised where it comes to rest,
  so one slide is one turn.
- **The scene's edge refuses a step** (BUILT) to an actor with Stays
  Across or Stays Down, Boundaries' traits, on the axis each names. The
  step is refused as a wall refuses it: `is blocked` is raised, no turn
  is spent, and a slide stops on the last square inside. `bumps into`
  is not raised; nothing is there to name. A pushed crate is asked with
  its own traits. Grid needs Boundaries for this. An actor with neither
  trait steps out of the scene.
- **Lets Through** (BUILT), Grid's, `lets-through`. A filled square open
  to the actors its `lets through` names. The step asks for whoever is
  moving, so a crate pushed at it goes in though its pusher could not.
  What cannot be pushed is found first: a crate resting on such a square
  is not a way onto it, and cannot be pushed off from a side its pusher
  may not stand on. It names one kind from the card: `lets through`
  holds one actor of it, a step of the trait keeps that actor's kind in
  the read-only `kind let through`, and the square test compares kinds,
  so every actor of the kind goes in after the named one is gone.
- **Marks a Tile** (BUILT), Grid's. `is entered by ⟨what⟩` is raised on
  a marker for each square a step lands on, a slide's included. Lets
  Through and Is a Goal require it.
- **Every how many turns** (BUILT). Takes a Turn's `turns per move`, on
  the card of Steps toward, Steps away from, Wanders a square at a time
  and Paces a square at a time: a count, 1 or more. One number per
  actor, so two of those abilities on one actor show the same value.
  `waits a turn` is raised on each turn that is not the actor's own, and
  `is about to take its turn` on the turn before one that is, for an
  actor slower than every turn. `turns until it acts` reports the
  count, its whole `turns per move` when it has just acted, 0 for one
  that never acts. Every actor counts from the game's one turn count,
  so two set alike act on the same turns. OPEN: no per-actor offset.
- **Is a Goal** (BUILT), Grid's, `goal-square`. A square that wants one
  kind resting on it, named as Lets Through names one and compared by
  kind. `covered` is read-only; `is covered` and `is uncovered` are
  raised on the change, and the rule raises `all goals are covered`
  when the last one is. `all goals are covered?` is false with no
  goals. An actor counts once it has arrived, not while its picture
  crosses. It fills nothing. Its reach is half the scene editor's tile,
  a constant: a goal is not a mover and has no tile size.
- **`something fills ⟨across⟩ ⟨down⟩ squares over?`**, Grid's, is the
  square test as one block, asked of the mover. It leaves what it found
  in the mover's read-only `in the way`.
- **Steps Away** (BUILT), Turn Moves', `steps-away`. Each turn it steps
  a square further from an actor, along the axis it is already further
  on. It does not try the other axis when that way is shut.
- **Strikes What It Bumps** (BUILT), Turn Moves', `grid-strikes`. A
  reaction to `bumps into`: what was bumped takes `strike damage`
  (default 1) if it has Has Health, and `strikes ⟨what⟩` is raised. A
  striker without Takes a Turn then ends the turn; one with it is
  already spending its turn. Turn Moves now needs Health. The trait
  expects Has Health ("What can be struck?").
- **`⟨what bumped it⟩ bumps into ⟨bumped⟩`**, Grid's, raised beside `is blocked` when what
  was in the way is an actor. It carries what was bumped and does no more:
  hurting it is a handler's, as with a stomp. This is what "hurts what it
  steps into" became.
- **The card could not make a turn-based game at all**, so it gains the
  player's side too: Moves a square at a time (`grid-controls`: the four
  arrow keys, its square, and a line ending the turn on each step
  finished), Is solid (`is-solid`, once Fills its square; offered in every
  kind of game since Solid has its own rule) and Can
  be pushed (`can-be-pushed`); and the enemy's: Steps toward ⟨whom⟩
  (`steps-toward`), Wanders a square at a time (`grid-wanders`) and Paces
  a square at a time (`grid-beat`).

OPEN: the actor-demo recorder (`yarn build:demos`) fails on a drawing's
"image" command. Found while recording this rule's strip, which recorded;
not caused by this work, and not fixed by it.

### 5. Everywhere: knocked back when hurt, and leaving something behind

BUILT.

- **Is Knocked Back**, in Health, requiring Has Health: contact damage
  shoves it `knock back` pixels (small, medium, big) straight away from
  what dealt it. A move and not a speed: whatever steers it sets its speed
  again the next frame, and a knock that lasted one frame would be none.
  Only contact damage knocks; `take ⟨n⟩ damage` said in code has nothing
  to be knocked away from. On the card: Is knocked back when hurt
  (`knocked-back`, How far).
- **Leaves ⟨what⟩ behind** (`leaves-behind`), a row and no rule: it asks a
  kind and writes `when this actor runs out of health: add actor ⟨kind⟩`
  at where this actor is. Asked again it is repointed in place. It leaves
  the thing and no more; removing the actor is still the game's own line.

## Not built

- Noticing as a trait of its own (step 3).
- Drops when you pass under, and charges when you line up: both want a
  line of sight, which nothing here measures yet.
- The stock library outside the bundle: BUILT since, for rules
  (STOCK_LOADING.md).
