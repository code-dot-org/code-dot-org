# Enhancements

## The problem

The Health Bar is not a thing. It is a RELATIONSHIP: a bar, an actor with
health, and a line pointing one at the other.

Everything in the lab was built for things. `Import…` writes a file into a
folder and touches nothing else, which is exactly right for a Coin and exactly
useless for a bar — importing one gives a project a file that draws an empty
track and stays that way. The recipe for making it mean something lives in the
actor's own DESCRIPTION, in prose:

> Point it at an actor with "subject" and it shows how much health that actor
> has left. Put it in the corner for a HUD, or add "Attached" to have it ride
> above the actor it is about.

Four edits across three files, three of which are only correct together. **A
description that contains a recipe is a recipe missing from the lab.**

The demo shelf found the same hole from the other side: the Health Bar is the
one stock actor that cannot be filmed, because a demo of it needs an actor with
health and nothing on the shelf has any (specs/RULE_DEMOS.md). That gives a
test:

> **If a stock actor cannot be demonstrated without a second actor the shelf
> does not have, it is an enhancement in disguise.**

## A subject, and sometimes an argument

An enhancement has a SUBJECT: the thing whose files it edits, and so the thing
it is asked for from. "Health and a bar above it" is an ACTOR's — the trait,
the property and both handlers land in that actor, and the bar it places is a
companion the actor makes for itself. "A camera that follows an actor" is the
GAME's: it aims the camera of the Viewport the Main Screen shows its level
through, and the actor appears in it as a value.

Reading the camera as an actor enhancement was wrong in the way that matters,
and it took building it to see. It was offered from the actor's own wand — "the
camera follows THIS one" — and answering wrote nothing at all into the file the
learner was looking at. The test is not which thing the change is ABOUT; it is
whose fact it is, and so whose file it lands in.

So an enhancement declares its subject, each wand offers what suits it, and one
that has to name something else ASKS: the shelf puts the question under the row
that raised it, with the choices read from the project. The camera asks which
actor to follow, and offers the project's `.actor` files.

## What an enhancement is

A patch, applied to an actor a project already has: rules imported, traits
elected, a companion actor placed, and the lines that aim them at each other.

**It writes blocks the learner could have written.** Everything an enhancement
does is ordinary rows appended to the chain under a `define actor`, or a hat
placed beside it — the same blocks the toolbox offers, in the order somebody
would have dragged them (`actors/enhance/patch`). Nothing is marked, hidden or
owned by the library afterwards. What it leaves behind is a project, and
deleting the rows undoes it.

**It appends at the end.** A row inserted into the middle of somebody's chain
moves their blocks about, and a world's wiring has to come after its placements
anyway: `set subject of ⟨the bar⟩` acts on a bar that has been added.

**It is idempotent.** Enhancing twice is a thing that will happen, because a
learner who cannot see what changed will do it again. Every edit asks whether
its row is already there, so the second time is a no-op rather than a second
bar.

**It says what it will touch, before it does it.** This is the only act in the
lab that edits files a learner made, so the dialog lists what lands in the
project the way the import shelves list what an import brings.

## What earns the name

More than one edit, or a companion actor, or a line aiming two things at each
other. Anything that is only "elect this trait" belongs on the rule shelf,
which offers exactly that in two clicks and should not be duplicated here.

**And a verb the actor did not have**, however few lines it takes. The enemy
rows made this explicit: two of those three write one `use trait` apiece, and
the paragraph above would send both away. The paragraph is measuring the wrong
thing.

What the rule shelf hands over is a RULE — a `.rule` file in the project and a
name in the rules list. It elects nothing on any actor. Between that and a
patrolling guard there is still a row to drag, the right trait to find among
ninety in a dropdown, and, before either, the knowledge that walking about is
called "Patrol". The cost a row saves is what the learner has to already know,
and that is not the same quantity as how many lines it writes.

So a row is welcome when it is one verb a learner would recognise as a want —
the `use trait`, and the rule imported if the project has not got it. That is
the whole of the second half of the test.

What is still not a row is a trait nobody arrives asking for BY NAME, because
something else always brings it: `Physics#Can Move` is the substrate under
every verb that moves, elected by Arrow Keys' traits and by Patrol's without
being mentioned, and a learner wanting movement wants walking or patrolling
rather than the thing underneath them.

**Falling is not one of those, and the first cut of this paragraph said it
was.** It claimed nobody arrives wanting gravity — that they arrive wanting to
jump, and jumping is a row already. That is true of a PLAYER and false of
everything else in a side-on level. The jetpack level's Blob elects
`Gravity#Affected by Gravity` on its own and has no jump and no keyboard; its
Rocket takes the same trait from a `falls` flag, which is one enemy built two
ways (`fixtures/jetpack`). "Walks a beat" supplies none of it — the Crawler
works because it patrols at a fixed height on a floor it was placed on, never
because anything holds it up. So falling is two rows of its own (below).

**The shelf is going to be a STEP, which is why the guard could relax.** Read
from an actor's own menu, a list of ninety verbs is a wall. Read as the "what
can it do" step of the Actor Creator — the wizard that will build an actor from
a name, a picture and a set of abilities — a broad list is the point rather
than the cost (`specs/ACTOR_CREATION_WIZARD.md`). Rows added from here on are
being added to that list as much as to this dialog.

## Where it is asked from

**On the actor's own row**, beside Rename, Clone and Delete — the menu for
things done TO one file (`files/FileMenus`). Enhancing is done to an actor, so
choosing the actor is not a question the dialog has to ask: it is answered by
whose row the menu belongs to, and the dialog's title says which one it is
about.

**And on the `define actor` block itself**, as a wand beside the actor's name
(`blockly/extensions/enhanceButton`) — the third of the buttons that ride on a
block, after the open button that opens a file and the mortarboard that opens a
lesson.
It is the nearer of the two routes: a learner looking at an actor's blocks and
wanting it to have health is already pointing at the actor.

**And on the Main Screen's inspector**, with nothing selected, which is the
same button on the other kind of subject (`mapEditor/MapEditor`). A game
enhancement is asked for from the game, for the same reason an actor's is
asked for from the actor.

It is not built on a read-only workspace, and that is where it parts company
with the open button and the mortarboard beside it: those two READ — a version being
previewed can still be looked into — and this one writes.

**And what opens is the Actor Creator's third step**, with a title and an
`Enhance` button instead of `Create` (`enhance/EnhancementChecklist`,
`specs/ACTOR_CREATION_WIZARD.md`). The dialog once drew its own list and
applied one row, on the reading that "one more thing" is a different act from
building an actor up. At thirty-odd rows that was the same question drawn
twice, and the frame with the prose inline was the one that read as a wall.
Ticks are held and folded over the source on the press, the same fold the
wizard makes (`enhanceWith`), so both surfaces agree on the order rows land
in and neither is a copy of the other.

## One kind of actor, one shape of patch

There were two. An actor a WORLD defined for itself — a `define actor` among
the world's own roots, named everywhere else by the world plus that block —
was the second address, and every patch carried a branch for it: a different
file, a chain found by block id, a hat whose subject was `any ⟨Ground⟩` rather
than `this actor`, a property block type keyed by the world AND the block. The
body of a patch was the same either way, which is what made the branch cheap
enough to keep for as long as it was kept.

It was retired because that branch was not the shelf's alone. Everything in
the lab that names an actor names it by module path, and every one of those
grew the same second address; what a world-defined actor still could not do
— declare a block or an event, be placed from a map — was the next instalment
of the same bill. Every actor is a file now, and a target is a file path.

What the branch taught outlives it: a patch is written against `this actor`,
and who a hat is about is `subjectOf`'s to answer, not the row's.

## The first one: health, and a bar above it

Every line of it lands in the ACTOR:

    actors/<target>.actor    define actor property ⟨health bar⟩ (actor)
                             use trait ⟨Health#Has Health⟩

                             when ⟨this actor⟩ is created:
                               add actor ⟨Health Bar⟩ as ⟨bar⟩ do:
                                 set fraction of ⟨bar⟩ to ⟨health ÷ most health⟩
                                 set parent of ⟨bar⟩ to ⟨this actor⟩
                                 set local position of ⟨bar⟩ to x 0 y −24
                                 set ⟨health bar⟩ of ⟨this actor⟩ to ⟨bar⟩

                             when ⟨this actor⟩ is damaged, and is healed:
                                 set fraction of ⟨health bar of this actor⟩
                                   to ⟨health ÷ most health⟩

The bar has no code; the actor moves it from its own, since an actor's code
hears only that actor (specs/ACTOR_SUBJECT_PLAN.md). The first `set
fraction` is there because no damage has happened when the bar is made.

(An earlier version added a `when ⟨this actor⟩ is removed: remove actor ⟨health
bar of this actor⟩` hat and elected the Attachment rule's `Attached` on the
bar. The bar is the actor's CHILD now — specs/PARENTING.md — which is what
makes it ride along and what removes it with the actor, and the rule is
gone.)

**No screen is touched, and the first draft's mistake is why that matters.** It
placed the bar in every `.world` and pointed it with `any ⟨kind⟩`, which was
wrong twice. Giving one actor a bar meant editing files about LEVELS — an
enhancement that says it edits an actor should edit an actor — and two of that
actor shared one bar between them, because "any" is one actor however many
there are. Six crawlers and a player is the ordinary case, not the exotic one.

**So the engine learned to say when an actor appears.** `is created` is an
event on the Space rule, raised by `World.place` for every actor, elected by
nobody: every actor is created, the way every actor has a position. It is
QUEUED like every other event, so a handler runs after the tick rather than
inside whatever placed the actor — which matters here more than anywhere,
because the commonest thing to do when an actor appears is to add another one,
and a world that grew while it was being built or walked is a list mutating
under somebody's feet.

That costs a frame: an actor placed while the world is described hears this on
the first tick, and its bar is over its head on the second. What it buys is
that `add actor` inside the handler is the same ordinary call it is anywhere
else.

**And the other end, because company has to leave too.** An actor removed with
its bar still in the world leaves a bar about nobody, hanging where its subject
used to be — so `is removed` is the second half of the pair, raised the moment
an actor actually leaves a world (both of `removeActor`'s paths pass through
one `detach`). That includes a level taken out of a Viewport, whose actors
are removed one by one. (`clear world` did not raise it, and is gone:
specs/RETIREMENTS_PLAN.md.)

**The actor remembers its bar in a property of its own**, which is what makes
the second handler possible: `add actor … as ⟨bar⟩` opens a block scope, so
that name is visible in that body and nowhere else, and a handler on the other
side of the file cannot see it. A property is what an actor has that outlives a
statement.

**`as ⟨bar⟩` rather than `this actor`**, because inside `add actor` the unnamed
reading rebinds `this actor` to the thing being placed — and both halves of
this wiring are about the actor that was CREATED, which is the handler's own
subject.

**24 above, in the bar's own frame.** `set parent` keeps the bar where
`add actor` made it, and one `set local position` after it puts it over the
head whatever the actor's size or heading — which is where the Attachment
rule's default used to put it, now said in the actor's file where it can be
read (specs/PARENTING.md).

## The second one: the camera follows it

A level bigger than the screen is the commonest thing a learner builds and the
commonest one they cannot finish — the player walks off the right-hand side and
the game goes on without them. The answer is the camera of the Viewport the
Main Screen shows its level through, given `Follows` and told whom to follow,
and none of it is anywhere near the actor. It is kept on the Viewport's
placement as its camera inspector keeps it (`placementCameras`), so the
inspector shows it as that camera's traits and fields and the code editor
shows nothing:

    screens/main.screen    the Game Viewport's camera:
                             traits  Camera Follow#Follows
                             values  actor to follow = any ⟨target⟩

**It is the GAME's**, and it is the counter-example to the Health Bar rather
than a repeat of its bug. Which camera the game looks through, and what that
camera is aimed at, are facts about the game's view; a camera is not an actor
and an actor cannot hold one. So the subject is the game, and the actor is the
ANSWER to the question it asks.

**One camera per Viewport**, so asking again REPOINTS it rather than adding a
rival: a second answer is a learner changing their mind. Whatever else the
camera elects is left as it was.

It used to write a `define camera ⟨Follow Camera⟩` and a `look through camera`
at the end of the world, after `load map`, because `any ⟨Player⟩` is read where
the camera is declared and one declared earlier sits still for the whole game.
A stored camera is declared after the screen's rows whatever they hold, so that
ordering is no longer something to get right.

## The pair: collecting, and the number it adds up to

The starter's own wiring, which every project that keeps a score writes again.
Two enhancements, one of each subject, and neither is worth much alone.

**Collects things, and scores for them** (an actor's):

    actors/<target>.actor    use trait ⟨Collection#Collects⟩
                             when ⟨this actor⟩ collects ⟨any⟩:
                               add ⟨10⟩ to the score

`Collects` is what lets an actor take a Coin — the coin already declares `Can
Be Collected`, and nothing happens until something can do the collecting. And
taking one is worth nothing until a handler says what it is worth: collection
knows nothing about scoring and scoring knows nothing about coins, which is why
the line between them belongs to the project.

**Ten, without asking.** The number is the starter's own, and it lands in a
block in the learner's file that they can read and change. A shelf that stopped
to ask would be asking about the one thing already in front of them.

**A scoreboard** (the game's):

    actors/scoreboard.actor  (new) Scoreboard, acting like the Label
                                   trait  Scoring#Watches the Score
                                   text   ⟨"SCORE 0"⟩
                                 when ⟨this actor⟩ sees the score change:
                                   set text to join ⟨"SCORE "⟩ ⟨the score⟩

    screens/main.screen      Scoreboard placed, docked in a bar a tile
                               high above the Game Viewport

**A kind of its own, rather than the stock Label placed and pointed at.** A hat
names a KIND, so one on `any ⟨Label⟩` would rewrite every label in the project
— including the ones the learner put there to say something else. So the
scoreboard is a kind that ACTS LIKE a Label, which is exactly what the
starter's own `scoreboard.actor` is.

**The trait is what makes the hat fire.** "Sees the score change" is an actor's
event and an actor hears it because it elected to watch. Without that row the
board draws its seeded text for the rest of the game, which is what this looked
like before the row was there.

**And it goes on the screen**, beside the Viewport rather than in the level it
shows, which is the piece a learner finds last and by accident: a score in the
level sits where it was placed and slides off the screen the moment anything
moves the camera. Docked, so it takes its share of any window
(specs/DOCKING_PLAN.md).

## The one that was a rule: typing out what it says

    actors/<target>.actor    use trait ⟨Writing#Shows Text⟩
                             use trait ⟨Time#Has a Timer⟩

                             define read-only string ⟨the whole line⟩
                             define number ⟨letters a second⟩ = 20
                             define event ⟨finishes revealing⟩
                             define block ⟨say ⟨words⟩⟩
                             define block ⟨show all of it⟩
                             set ⟨timer runs⟩ of ⟨this actor⟩ to ⟨no⟩

                             when ⟨this actor⟩'s timer fires:
                               …one more letter, and the cue on the last

**It used to be `Reveals Text`, a rule**, and the only thing that ever elected
it was the Speech Box. What a rule buys is a mechanic several kinds share, that
a world can ask about, that other rules depend on; this was one kind's, and the
price of pretending otherwise was 40KB of generated workspace and a paragraph
of wiring in every scene that wanted one.

**So the same blocks are written twice from one place** — `actors/typewriter`.
The Speech Box is BUILT with them, so a box a learner drags in types its lines
without being told to; this hands them to anything else with words. Two
tellings of six declarations would be two things to keep in step, which is the
argument the Health Bar's shared drawing already makes.

**It is built for a module path, not written out.** Every own member's block
type and exported name carry the file that declared it
(`ruleRegistry.memberLocalName`), so a Label's `say` is a different block from
a Speech Box's — and a patch that hard-coded either would write a file naming
blocks nothing defines. That file still compiles and still generates nothing,
which is exactly the failure the running half of its test is for.

**It elects only what is missing.** A Label already shows text — that is what a
Label IS — so the patch adds the clock and leaves the words alone.

**It does not draw the words**, which is the division `Shows Text` already
makes: this decides how much of the line is showing and the actor decides what
showing looks like. A Label, a Button and a Speech Box all draw `text` already,
so any of them types itself out with nothing else done.

## The assembly: walking and jumping

    actors/<target>.actor    use trait ⟨Jumping#Jumps⟩
                             use trait ⟨Arrow Keys#Moves Across⟩
                             use trait ⟨Input#TakesKeyboardInput⟩

                             when ⟨this actor⟩ presses ⟨space⟩:
                               make ⟨this actor⟩ jump

**Three traits out of three rules, and none of them is a platformer alone.**
This is the plainest case for the shelf's own test: no companion actor, no line
aiming two things at each other, just more than one edit — and a learner who
knows they want a character that runs and jumps should not have to know that
jumping is a separate rule from walking, and that both are separate from
reading a key.

**The library already ships this assembly as an ACTOR**, the stock Platformer
Player, and the difference is whose actor it is. Importing that gives a project
a new actor with a stock drawing and a stock name; this gives the controls to
the actor the learner already drew. The two must write the same blocks, so a
test holds them to it: written twice they would drift, and the one that drifted
would be the one nobody read.

**Gravity is not elected, and arrives anyway.** `Jumps` is written against
`Affected by Gravity` and a trait brings its own dependencies, so saying both
would say the same thing twice — the same reason the stock Player says neither.
The rule file still lands, which is why `brings` names it: what a learner is
told is what arrives, not which line asked for it.

**Across, not down.** `Arrow Keys` has two traits and wanting one is not
wanting the other (`rules/stock/arrows`). A platformer that elected `Moves
Down` would have an up arrow that flies and a down arrow that beats gravity
into the floor, so the row says so in its own description rather than leaving
it to be discovered.

**It asks for the whole handler, not just the hat**, which is where its
`applied` parts company with the climb enhancement's. That one reads a bound up
arrow as climbing, because in a game with ladders it is. Space is not like
that: a project may well press it to shoot or to talk, and reading such a
handler as "already jumps" would leave an actor that could never be given a
jump — silently, since an enhancement that believes it is applied does nothing
at all.

## The three an enemy is made of

    actors/<target>.actor    use trait ⟨Patrol#Patrols Across⟩
    actors/<target>.actor    use trait ⟨Health#Deals Damage⟩
    actors/<target>.actor    use trait ⟨Steering#Chases⟩

                             when ⟨this actor⟩ is created:
                               set ⟨actor to chase⟩ of ⟨this actor⟩
                                 to ⟨first actor of ⟨any ⟨Player⟩⟩⟩

**Three rows and not one**, though the Crawler every platformer starts with is
the first two applied to one actor (the starter, `constants`). They are
separately wanted: a spike hurts without moving, a lift patrols without
hurting, and a chaser does neither on a beat. Bundling them would make the
common case one click and every other case a click plus an undo.

**Damage is dealt by one actor and felt by another**, and the row is about the
dealing. A spike does not care who walks into it; a player with no health walks
through one unharmed and correctly. So "Hurts what it touches" gives the
hurting and leaves the feeling to the health row, rather than reaching into an
actor nobody asked about. Its description names the TRAIT rather than that row,
because a row's title quoted in another row's description is a coupling — and
because two buttons carrying the same words are ambiguous to anything matching
them by name, a screen reader included.

**Chasing is the second thing to ASK.** `actor to chase` starts empty and stays
empty until something says, so the trait alone is an enemy standing perfectly
still with nothing anywhere to explain it. Which actor cannot be read off the
project, and guessing it from where the sparkles were opened is the mistake the
camera already made and taught. This is the first row to ask that question on an
actor's behalf, and it leaves the actor itself out of the answers: told to chase
its own kind, a hunter picks the nearest, which is usually itself.

**The line goes in a `when it is created` hat.** Every frame would ask sixty
times a second a question whose answer changes once; once in the world would
aim the chasers that were there at the start and leave every later one standing,
which is exactly what a spawner makes. And the value is `first actor of ⟨any
⟨kind⟩⟩`, because the property holds one actor and a list in that socket
compiles and chases nothing.

**Asked again, it repoints.** An actor chases one thing, so saying it twice is
a learner changing their mind rather than asking for a second hat — the reading
the camera settled on, and the same edit in place.

**The shared helpers start here.** `enhance/actorPatch` holds the four answers
every actor enhancement needs — which file and root, who a hat is about,
whether a trait is elected, how to rewrite one file — because these three would
otherwise have made seven copies of the same forty lines. The four that predated
it carried their own until every actor became a file, which left each copy a
one-liner; they read the shared ones now.

## The enemy's gun: shooting whenever it can

    actors/<target>.actor    use trait ⟨Zapping#Zaps⟩
                             set recharge time of ⟨this actor⟩ to ⟨1.5⟩
                             when ⟨this actor⟩ has recharged: make ⟨this actor⟩ zap

                             when ⟨this actor⟩ zaps:   (the player's, shared)
                               add actor ⟨the shot⟩ as ⟨shot⟩ do:
                                 set position of ⟨shot⟩ to mine
                                 set velocity of ⟨shot⟩ to ⟨0, -6⟩ turned by
                                   my rotation

**The player's gun with the key swapped for a rate.** Zapping asks for an
asking and a sending (`rules/stock/zaps`). The player's row asks on a key; an
enemy has no key, so this one asks every frame and lets the recharge say no.
The rate an enemy fires at is therefore Zapping's own `recharge time`, set to
a number in the actor's file — a timer would say the same thing in a second
rule. The sending is the player's, exported from that row rather than copied,
so the two guns cannot fire differently.

**It asks what to send, and nothing else.** The first cut asked whom to aim
at instead, sent a stock Shot without asking, and aimed every shot with a
loop over the target kind. That was two questions folded into one row by
answering one of them in the library, and the shelf's rule is one question
per row. Aiming is a different verb: a rule that turns an actor toward
something is a row of its own, not built, and an enemy given both fires at
whatever it was turned toward. Two rows a learner composes, which is what the
shelf is for.

**The library holds a Shot** (`actors/stock/shot`), a small square that
moves, collides, hurts and expires, so a project that has no bullet yet has
something to answer the question with. Once imported it is the learner's to
repaint. It hurts where the player's chosen shot need not, because an enemy's
shot that did nothing would be a decoy; damage is felt only by an actor with
health.

## Falling, and something to land on

    actors/<target>.actor    use trait ⟨Gravity#Affected by Gravity⟩

    actors/<floor>.actor     use trait ⟨Gravity#Acts as Ground⟩
                             use trait ⟨Solid Bodies#Solid⟩

**One sentence from two ends**, which is why they were added together. An actor
that falls with nothing underneath drops out of the world, and a floor in a
game where nothing falls is a picture.

**Falling is not the platformer row with things taken out.** That one gives a
control scheme — keys, a jump, a hand on the thing. This gives only the pull,
which is what an actor that must NOT be steered wants: a blob that walks the
floor, a crate that drops when its ledge goes.

**It counts an actor that jumps as already falling**, because a trait brings
its own dependencies and `Jumps` is written against `Affected by Gravity`.
Offering it to a platformer player would write a second line saying what the
first already says, which is the reason the stock Player elects neither twice.
The check knows about that one trait and does not pretend to be exhaustive: it
is the row next to this one on the same shelf.

That check also caught the shape of a bug worth naming. `applied` knew about
`Jumps` and `apply` did not, so the shelf said "already has this" and would
have added the line anyway to a caller that asked. **The two halves have to
read one predicate**, or a row says one thing and does another; nothing
reachable through the dialog hit it, because the dialog disables a row it has
been told is applied.

**Holding things up is two traits and two claims.** `Acts as Ground` is what
gravity's landing step looks for — what makes a thing something to come to rest
ON, and what "is on the ground?" reads. `Solid` is what stops one body passing
through another, which is collision's business rather than falling's. A ledge
wants both; a wall wants only the second, and a cloud platform you jump up
through wants only the first. The Ground the library ships elects exactly this
pair.

## Saying things, in a bubble

    actors/<target>.actor    use trait ⟨Speech#Speaks⟩
                             define property ⟨speech bubble⟩ (actor)

                             when ⟨this actor⟩ is created:
                               add actor ⟨Speech Bubble⟩ as ⟨bubble⟩ do:
                                 set opacity of ⟨bubble⟩ to 0
                                 set parent of ⟨bubble⟩ to ⟨this actor⟩
                                 set ⟨speech bubble⟩ of ⟨this actor⟩ to ⟨bubble⟩

                             when ⟨this actor⟩ starts saying:
                               set text of ⟨speech bubble⟩ to ⟨saying⟩
                               set height of ⟨speech bubble⟩ to fit the words
                               set opacity of ⟨speech bubble⟩ to 1

                             when ⟨this actor⟩ stops saying:
                               set opacity of ⟨speech bubble⟩ to 0

What Sprite Lab calls `say`. BUILT, December 2026, for the starter mode
(specs/STARTER_MODE_PLAN.md) and offered to everybody.

**The Health enhancement's shape**: the actor brings a companion when it is
created, remembers it in a property of its own, and fills it in its own code.

**The wait is the rule's.** Nothing in the engine pauses, so `make ⟨actor⟩
say ⟨words⟩ for ⟨seconds⟩ seconds` writes the words and a time to stop at.
The Speech rule's step compares the clock each frame and raises `stops
saying`. Saying something else meanwhile replaces the words and raises
`starts saying` again, with no `stops saying` between. No words is silence.

**The rule draws nothing.** A rule cannot add an actor. It raises two events
and the project answers them: here with a bubble, elsewhere with a caption or
a sound.

**The bubble is the actor's child, and level.** A child is in its parent's
space and goes when its parent goes, which a bubble wants. A child also turns
and grows with its parent, which it does not: over a spinning coin it spun.
So the Speech Bubble elects `Shows Speech`, the rule's second trait, whose
step sets its turn to 0, its scale to 1 and its place to over its parent's
head, each frame, in the world's terms. The engine works those back into the
parent's frame. The place is half the parent's drawn height up, half the
bubble's own, and a gap, so the bubble's foot stays put as it grows.

**The size is a guess.** Nothing measures drawn text from blocks, so the
handler takes a letter to be 6 wide. A short line gets a bubble as wide as
its words, no narrower than 36; a long one gets the widest, 120, and a line
for every eighteen letters. A sentence of long or wide words can run over.
OPEN: a measured size wants a `size of ⟨words⟩ at ⟨width⟩` block, which
nothing else has asked for yet.

**The tail is a triangle**, its point toward the speaker. `draw triangle`
was added to the drawing blocks for it, as a block any drawing can use. It
is filled with no outline over the panel's edge, and its two sloping sides
are then drawn as lines from that edge: an outlined triangle's corners stood
proud of the edge.

**It is kept in view, as a best effort.** The same step looks for the first
camera whose view holds the speaker and keeps the bubble inside that view. A
bubble at a side edge slides inward and its tail slides back along it, so the
tail still points at the speaker. A bubble with no room above goes under the
speaker with its tail on top. The rule says where the tail is in two
properties of `Shows Speech`, `tail at` and `tail side`, and the bubble's
drawing reads them.

What "best effort" leaves out, all OPEN:

- A view is taken as level and unzoomed. A rule cannot read a camera's zoom,
  and the step does not turn the view's rectangle. Under a zoomed or turned
  camera the bubble can still be cut.
- With several Viewports onto the World, the first camera that sees the
  speaker decides. The bubble may be cut in another.
- A speaker no camera sees gets its bubble where it would be anyway.
- Two speakers closer than their bubbles are wide overlap.

## Being collected

BUILT, December 2026 (`enhance/canBeCollected`): **Can be collected**, the
other end of Collects things. It elects Can Be Collected and imports
Collection, and writes nothing else. Asked for by the starter mode, whose
learner cannot open an actor to elect a trait.

Taken away from an actor that could be collected before it was given, it
takes the trait all the same: nothing records which of the two wrote it.

## How the game ends

BUILT, December 2026 (`enhance/endings`), for the starter mode's game card
and offered on the Main Screen's shelf under its own heading.

- **Lost when somebody runs out of health** (`lost-when-out`). Asks which
  kind, of those that have health. Writes on the Main Screen
  `when any ⟨kind⟩ runs out of health: lose the game, remove actor ⟨it⟩`.
- **Won when everything is collected** (`won-when-collected`). Asks which
  kind, of those that can be collected. Writes
  `when any ⟨kind⟩ is collected: if how many ⟨kind⟩ in ⟨what can be
collected and is not yet taken⟩ = 0, win the game`.

Each imports Goals and brings a Banner: an actor of its own acting like the
Label, electing Watches the Ending, placed over the middle of the screen in
no region of the layout. It says YOU WIN or GAME OVER.

The handlers are the screen's, not the actor's: which kind ends the game is
a fact about the game, and a second kind is a second handler beside the
first. Neither stops the game, as Goals does not.

The Banner and the Scoreboard now say they are for an interface, so a
level's palette of game actors leaves them out.

## Taking one away

BUILT, December 2026, for the starter mode's card, whose learner cannot open
the actor to delete what was written (specs/STARTER_MODE_PLAN.md, "Taking a
verb away"). `withoutEnhancement(source, target, id)` works for every
enhancement with no code of its own: it applies the enhancement to an empty
copy of the actor to learn what it writes, holds back what the actor's other
enhancements also write, and removes the rest. A handler changed since it
was written is kept. Imported files are kept.

The game's are taken from the Main Screen the same way
(`enhance/screenPatch`): the placements an enhancement adds, the region of
the layout each is docked in, its handlers, and what it sets on a
Viewport's camera. A split left with one side is that side.

OPEN: the Enhance checklist does not untick with it. An enhancement that
writes animations or a drawing would leave those behind; none of the thirty
does today, and nothing checks that.

## How to write one

This document is the design: what an enhancement is, which ideas earn a row,
and why each of the built ones is shaped as it is. The PROCEDURE — the helpers
to build a patch out of, the five shapes a row comes in, how to find the block
types, what to shelve it under, and the mistakes that were made writing the
ones that exist — is "Adding an enhancement" in
[AGENTS.md](../AGENTS.md#adding-an-enhancement), beside the procedures for
adding a rule and a stock actor.

## Testing one

Two halves, and the second is the one that matters. The patch's arithmetic —
what it imports, that it is idempotent, that it refuses what it should — is
ordinary unit work. Whether the blocks it wrote are the RIGHT blocks is a
question only compiling and running the project answers, so
`actors/enhance/__tests__/health` does that: it enhances a Platformer Player,
compiles the project with the real generator, and asserts that the bar draws
the player's health, halves when the player is damaged, and rides above it as it
falls. Cutting any one of the wiring lines fails it.

And it places THREE players, because one is the case that hid the first
draft's bug: three of them get three bars, each over its own head — and
removing one of them takes that one's bar and leaves the other two standing.

## The catalogue this opens

Named here because the shape is worth seeing before the second one is built,
and because each is an argument for the concept rather than a plan:

- **A meter for something it already has** — the health bar; a cooldown bar
  wired to Zapping's recharge; a stamina meter. The interesting question each
  one asks is _attached or HUD_, which is the thing a learner cannot guess.
- **A second pool that bends a rule's arithmetic** — shields (absorb before
  health, a step ahead of Health's), armour, lives and respawn (`runs out of
health` is
  already an event), and the flicker that makes Health's existing mercy time
  visible.
- **A voice** — a Speech Box that rides above an actor, a name plate, a
  floating "+10". Composition of Writing and a parent, no new rules. Typing
  what it says is built (above), and is the first one whose blocks used to be a
  rule.
- **A verb it did not have** — zaps, chases, is pushable, damages on touch.
  Collecting is built (above), and so now are chasing, damaging on touch and
  walking a beat (above) — the three an enemy is made of. Being pushable is
  the same shape again. Shooting whenever it can is built (above): the
  control-scheme row's sending, fired on a rate rather than a key. Turning
  toward somebody is not, and is the row that would make it aim.
- **A control scheme** — the keys and the traits behind them, as one act.
  Walking and jumping is built (above); climbing with the arrows is built and
  was a rule before it; a top-down scheme and a driving one are the same shape
  with a different pair of traits; shooting on the space bar is one too, and
  is shelved with them. The interesting question each one asks is _which
  keys_, which is why the answer is left as blocks in the actor's file.
- **A relationship with the world** — stays in bounds; is a checkpoint. No
  picture at all, pure wiring. The camera is the one of these that is built
  (below).
- **A look that reports state** — flicker while hurt, tint while powered up, a
  trail of fading copies.
