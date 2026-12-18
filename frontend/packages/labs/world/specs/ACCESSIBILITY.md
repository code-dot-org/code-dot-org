# Accessibility: the gaps, as they are found

A ledger, kept as the lab is built. Each phase adds what it found and marks
what it closed; nothing is taken off, so the record says when a gap opened
and what closed it. The floor is WCAG 2.2 AA; criteria are cited where one
plainly applies.

None of this has been tried with a screen reader. Most of it has not been
tried with a keyboard alone. Those two passes are owed for every phase
below, and are listed last.

## What already holds

- **The scene stage speaks.** A placement is pixels on a canvas, not an
  element, so the stage announces what keyboard actions did through a
  polite live region: a resize's size, a turn's angle, the box it is in
  (`SceneStage`, `say`; specs/BOXES_PLAN.md). The arrow keys cycle the
  selection, Shift and an arrow nudges it, Enter opens its code, Delete
  removes it.
- **The breadcrumb is a list in a `nav` landmark**, the separators hidden
  from assistive technology and the last step marked `aria-current`.
- **Icon-only buttons carry names**: Undo, Redo, the Screen or Scene actions,
  every folder button.

## Open

### The Actor Palette and the brush (SHELL_PLAN.md, steps 2 and 3)

- **Nothing can be placed from the keyboard.** A tile takes an actor in
  hand, and only a click on the stage places it; the stage's keys are for
  selecting, and with an actor in hand it ignores them. (2.1.1 Keyboard.)
  Wanted: with an actor in hand, the arrows move a cursor cell and Enter or
  Space places or takes away there, said aloud.
  CLOSED by PURPOSE_PLAN.md, step 5: so they do, and the canvas's name
  says so while an actor is in hand.
- **A stroke is a drag.** Painting a row is one drag; the same row is a
  click per cell, which is the single-pointer way (2.5.7 Dragging Movements
  holds), but slow. Recorded so the keyboard answer above covers it too.
- **Which tab an actor is under is said only by being under it.** The
  tabs are a segmented control; whether a screen reader hears the actors
  change when the tab does is untested.

### The toolbar (SHELL_PLAN.md, steps 4 and 5)

- **Undo says nothing.** The buttons and the keys work, but what was undone
  is not announced, and the stage's region says only what the keyboard
  moved. (4.1.3 Status Messages.)
  CLOSED: an undo or a redo says what it changed ("Undid: moved Score"),
  found by comparing the scene before and after (`sceneChange`), since the
  history keeps whole files and no names for its steps.
- **The keys are found only by hovering**, in the buttons' titles. Nothing
  lists them.
  CLOSED: `/` anywhere outside a field, or the scene editor's Keyboard
  shortcuts button, opens a dialog listing the keys of the scene, the
  palette and the animation timeline (`layout/worldShortcuts`). The
  dialog is lab2's, moved to `@code-dot-org/lab`; the listing is kept by
  hand beside the code that handles each key.

### Add Rules in the toolbox (SHELL_PLAN.md, step 6)

- **A button inside Blockly's tree.** It is an ordinary button reached by
  Tab, but where Tab lands relative to the tree's own arrow-key walk is
  untested.
  CLOSED: tried in the browser. The tree is one Tab stop, walked inside by
  the arrows; Tab from it goes to Add Rules, then Rules in Play, then the
  workspace.

### The Actor Editor (ACTOR_EDITOR_PLAN.md)

- **A page's name is a button, not a heading.** The Actor Editor's `h2`
  went with its title row (SHELL_PLAN.md, "Modes"): the actor's name is the
  header's picker button, as a screen's name already was. The Rule Editor's
  `h2` went the same way. A screen reader that moves by headings finds no
  page's name; the mode button and the name are the first stops in the
  editor, after Back when there is one.

- **Back is an icon.** Its name says where it goes ("Back to Player"), and
  so does its tooltip. With no page behind it is drawn disabled, named
  only "Back", so the controls after it do not move. It is never the
  control focus lands on; going back to the last page behind disables it
  under focus, and focus then goes to the page's name.

- **A trait is a `<details>`.** Its header is the `<summary>`, which a
  keyboard reaches by Tab and opens by Enter or Space, and which is read as
  expanded or collapsed. Rule and Remove are inside the item, not in the
  header, since a control inside a `<summary>` is not reachable on its own.

- **Focus after an in-place change.** Rename and Delete on a property swap
  its row for a field or a question in place; where focus goes when the
  row comes back, and after the property is gone, is not managed.
  (2.4.3 Focus Order.)
  CLOSED: Rename puts focus in the name field and Delete on Cancel; backing
  out returns it to the button pressed. A saved rename brings focus to the
  row under its new name, and a delete to New property.
  Since November 2026, Edit in place of Rename and the same: Edit puts
  focus in the name, Update brings it to the row under its name, and a
  delete to Add property. Add property puts it in the new name; Add, on
  the new property's value, and Cancel back on Add property. The form is
  a group named for what it is ("New property", "Edit lives").
- **The preview is a picture with a name**, and says nothing of what the
  actor looks like beyond it.
- **The "+" between sections**, which is now how an actor's drawing, its own
  blocks and events and its every-frame work are added, is drawn on the
  Blockly canvas; whether it is reachable from the keyboard is untested,
  and was before this phase too.
  CLOSED for the keyboard: it was not reachable (a `role="button"` with no
  `tabindex`, and Blockly's arrows walk blocks only). Each "+" is now a Tab
  stop after the workspace; Enter or Space opens its list of events,
  Escape comes back to it, and the section a choice adds takes focus.
  Each is drawn 18 pixels across, and the one above the first section was
  10.8 pixels from it, which 2.5.8 does not allow an 18-pixel target.
  CLOSED: each now reaches 24 pixels across at full zoom, a transparent
  circle behind the drawn one, so it passes whatever is beside it.

### Docking (DOCKING_PLAN.md)

- **Docking is a drag, and only a drag.** There is no key and no
  single-pointer way to dock a placement: the zones appear only while
  dragging. (2.1.1 Keyboard; 2.5.7 Dragging Movements.) Undocking has a
  button and a docked side's size has a field, so those two are covered.
  Wanted: a "Dock" choice in the inspector — which edge of the screen, or
  beside which docked placement — doing what a drop does.
  CLOSED by PURPOSE_PLAN.md, step 5: "Dock…" opens a menu of the same
  zones, and a choice is said aloud.
- **A zone is shown only by a tint**, and nothing is said when one is
  entered or when a placement docks. (1.4.1 Use of Color, for the tint
  alone; 4.1.3 Status Messages.)
  CLOSED: a zone is outlined as well as tinted, and the stage's announcer
  says "Let go to dock: …" on entering one, in the Dock… menu's words, then
  what the drop did: docked there, or undocked and floating.
- **Dragging an Interface Actor out of the palette** (step 9) places and
  docks one in a single gesture. Its keyboard route is two acts: the
  brush and Enter, then Dock…. Both exist, so 2.1.1 holds; the drag is the
  shorter path only for a pointer. The zone it lights is a tint, as above.
- **The line between two sides is grabbed within six pixels.** Small for a
  pointer that is not precise (2.5.8 Target Size is about controls, and
  this is one); the size field is the alternative.
  NARROWED by DOCKING_PLAN.md, step 8: with a docked placement selected,
  each of its movable edges has a grip 28 pixels long, and Alt and an
  arrow moves the line. Unselected, the line is still six pixels.

### Shelves by purpose (PURPOSE_PLAN.md, step 3)

- **"Show everything" changes a list without saying so.** Ticking it
  adds rows under it, and clearing it takes them away, which a screen
  reader is not told; nor is it told how many the box is hiding.
  (4.1.3 Status Messages.) Wanted: the box's label, or a line beside it,
  saying how many more it shows.
  CLOSED: its label ends with the count ("(30 more)"), and ticking or
  clearing it says "30 more shown" or "30 hidden".
- **The fold is not redone.** The checklist decides which groups are shut
  when it first draws; "Show everything" then adds up to 29 rows open,
  which is a long walk by Tab.
  CLOSED: a group that arrives later is folded by the same rule when it
  does, so the groups "Show everything" brings to a long list come shut;
  a group already shown keeps whatever it had.

### Placing and docking from the keyboard (PURPOSE_PLAN.md, step 5)

- **The cursor is found only by being moved.** It starts in the middle of
  the scene on the first arrow, and nothing says where it is before then;
  Enter before any arrow does nothing, silently.
  CLOSED: it is put in the middle when the keyboard reaches the stage, and
  said ("Cursor at column 6, row 6. Enter or Space places a Player
  there."); an Enter before then shows and says it, placing nothing.
- **Placements are named by their ids** in the Dock menu ("Above
  HealthBar"), which are what the inspector shows but not always what a
  learner would call them.
  CLOSED: a placement is named by its id and its kind, "Below Game
  (Viewport)", in the menu, its group headings, and what docking says.
  The kind is left off where the id begins with it ("HealthBar",
  "Label2").
- **Reaching the stage from a tile is a walk by Tab** past the rest of the
  palette; taking an actor in hand does not move focus to the stage, which
  is right for a pointer and long for a keyboard.
  CLOSED: Enter or Space on a tile takes the actor and moves focus to the
  stage, which says where its cursor is; a click leaves focus on the tile.
  Open and Delete under the tile are now the long walk instead: back by
  Shift+Tab, past Add New Actor and every tile after it. Escape on the
  stage brings focus back to the tile, but puts the actor down, and so
  takes Open and Delete away with it.
  CLOSED: taken by a key, the first Escape on the stage goes back to the
  tile with the actor still in hand, so Open and Delete are the next Tab
  stops, and says "Coin still in hand. Escape again puts it down."; Escape
  on the tile puts it down. Taken by a click, one Escape puts it down.
  REOPENED IN PART (November 2026): Open and Delete moved from under the
  tile to the palette's foot, named "Open ⟨actor⟩" and "Delete ⟨actor⟩",
  so a held tile is the size the others are. From the tile they are past
  the tiles after it by Tab, ahead of Add New Actor.

### Finishing the shell (SHELL_FINISH_PLAN.md)

- **A place's picture in the switcher has no text of its own**: the name
  under it labels the button, and the picture is decorative (`alt=""`).
  What the place holds is not said.
- **Layers in front vanish without a word** when a layer is pressed in
  the strip; only the box "Show all layers" says they can come back.
  CLOSED: the layers in front are no longer hidden. They are faded, and
  those behind dimmed. The toolbar button that steps them from dimmed to
  hidden to shown names its state ("Other layers: hidden") and says the
  change.
- **The fading and dimming of layers is visual only.** A reader is not
  told that only the selected layer's placements can be clicked, or which
  layer a placement under the pointer is on. Partly met: the arrow keys
  select only among the selected layer's placements, as a click does, and
  with a kind in hand the keyboard cursor says "a Coin is here on Back"
  over one on another layer, which Enter paints over rather than takes
  away.
- **A camera's inspector takes the place of its owner's, and focus is
  not moved**: pressing a row of the camera list, or Add a camera, removes
  the button that was pressed, so focus falls to the page; Close and
  Remove this camera do the same coming back. Focus should land on the
  camera inspector's heading going in, and on the camera's row (or Add a
  camera) coming back.
  CLOSED: a Viewport now has one camera, opened from its Camera row and
  left by Close; focus goes to the inspector's heading going in, and to
  the Camera row coming back.
- **A door that opens a file leaves focus behind**: Edit picture, Edit
  background, Edit theme, an effect's Edit, a rule's Open, and every New
  that opens what it made put another editor in front, and focus stays on
  the page rather than moving into it or to its breadcrumb. Nothing is
  said, either; the breadcrumb changing is the only sign.
  CLOSED: whenever the breadcrumb's last step changes, focus goes to it,
  the name of what is now open, marked as the current page; going back
  along the trail does the same. Tab from there goes into the page.
- **The effect row's More and the sound shelf's Rename and Delete are
  small text buttons in a dense row**; their names say whose they are
  ("More for Glow", "Rename coin.mp3"), but their targets are under 24
  pixels tall at the extra-small size.
  WRONG, found by measuring: the design system's extra-small buttons are
  24 pixels tall (`1.5rem`), and the effect row's Edit, Remove and More
  measured 24 or more in the browser.
- **No single place lists a kind's files** now the folder buttons are
  gone: pictures are reached through an actor's look or a background
  field, effects through an actor's Effects tab. A learner who knows a
  picture's name but not what uses it has no list to search. Rules
  (Rules in Play) and sounds (the sound shelf) still have one.
- **`set sprite`'s open button is an icon in a Blockly field**, named by
  its tooltip ("Open the file this comes from") as `use trait`'s is; it is
  reached from the keyboard only as any Blockly field is, which no pass
  here has checked.
  CLOSED: checked on the Door's step in Jetpack. Blockly's arrows stop on
  it and Enter opens the file. It had no name (`role="none"`, no label);
  `FieldButton` now labels an icon-only button by its tooltip
  (blockly specs/fields.md, FLD-18), which also names the `if` block's
  "Add another branch" in the block's own label.

### Animations on the actor (ANIMATION_PLAN.md)

- **The animation row's buttons say which is chosen** (`aria-pressed`)
  and Main says it plays "when made"; the preview of the chosen one is an
  image named for it ("Pilot, Fly at its start"). Choosing one changes the
  picture and says nothing else.
- **The timeline is a slider** (`role="slider"`, the time as its
  value text), moved by the arrows, Home and End. What it does not say:
  which tracks it has and where their keys are, which are drawn and
  hidden from a screen reader; and Play changes the picture with no word.
- **Each key is a button** named for its track and time and pressed when
  chosen, so the keys a screen reader could not find on the strip are in
  the tab order, one stop each; Alt and an arrow move one, Delete removes
  it. Dragging is never the only way. A key moved or removed is said
  ("Scale key moved to 0.4 s"); focus stays on a moved key, and goes to
  the next key on its track after a delete, or to the timeline when none
  is left. Times are named to the hundredth: at a sheet's 7 frames a
  second, two keys at the same tenth had one name.
- **The values at the playhead are labelled fields**, and one not keyed
  there says so in words ("Between keys", "Held from the last key"), not
  only in italics. The section is named for the time.
- **Add frames** is the old dialog, keyboard and screen reader as before
  (each cell a button saying which frame it becomes); its frame rate is a
  labelled field that says what it will take when it will not.

### Actors only as data (ACTORS_AS_DATA_PLAN.md)

- **The icon picker is a labelled list of buttons**, each named for its
  icon and pressed when chosen; the picture in each is hidden from a
  screen reader, the name says it. A group of sixteen tab stops, where a
  radio group would be one: noted, not changed.
  CLOSED (November 2026): the sixteen are one tab stop, the chosen icon
  or else the first, and the arrows, Home and End move among them
  (`layout/rovingGrid`). Moving does not choose; Enter or Space does.
- **What it is** is a named group: Acts like is a labelled dropdown, Is a
  record a checkbox with its meaning in a line of text after it.
- **A picture is chosen from a labelled list**, in the Actor Editor and
  in the scene inspector alike, never typed; the one held is said even when
  the project no longer has it. Not done: the list names files, and says
  nothing of what is in them.
- **A trait's Rule button** is named for the rule it opens ("Open the
  Jumping rule"), beside a Remove named for the trait.
- **The confirm prompt** — asked before deleting an animation, among
  others — is an alert dialog named by its title: the shared prompt
  (`usePrompts`) is the design system's Dialog. Enter confirms, Escape
  cancels.
- **What an actor is for** is said as text beside its name, not offered as
  a control, since it does not change.

### The Rule Editor (RULE_EDITOR_PLAN.md)

- **The side panel is a region** ("Properties and traits") of headed
  sections. Each heading is a button: the rule's name goes back to the
  rule, a trait's opens it, and the one open is `aria-current`.
- **Every control names its property**: a default by the property and its
  kind ("Amount of gravity (number)"), the read-only box by the property
  ("Only this rule sets amount of gravity"), Change and Delete by it.
  Built so after a test found six checkboxes all called "Only this rule
  sets it", which a list of form controls could not tell apart.
- **Focus is placed**: opening a trait, its view's heading; back, the
  trait's name in the panel. A new trait opens with focus on its heading.
- **What a rule declares is listed as text**: its events, blocks and
  steps as they read ("⟨faller⟩ is resting on ⟨ground⟩ — reports a
  boolean"), each a list item under a heading.
- **What it is for** is a native `textarea` with a label, there being no
  design-system one.
- **A member's Edit and Delete are named by how it reads** ("Edit is on
  the ground?, reports a boolean"), and New event and New block sit under
  each list. Back from a member's page puts focus on its Edit; a delete,
  on the row that took its place, else New. The member's page is the
  actor's, with its own ledger below, and adds Reports, a labelled
  dropdown.
- **A step's page** opens with focus on its heading ("Step: applyVelocity");
  its name and when it runs are a labelled field and dropdown, with the
  moment's own summary below them in words. A step's Edit and Delete are
  named for it ("Edit applyVelocity, during push").
- **A reaction's page** opens with focus on its heading ("Carries: when …
  collects …"); the event it answers is a labelled dropdown ("Answers").
  Its rows' Edit and Delete are named by the hat's words, whose sockets
  read as "…", so two reactions to one event cannot be told apart by name.
  OPEN.
- **A trait's Rename and Delete** are named for it ("Rename Acts as
  Ground"); the rename is a labelled field in place, Enter saving and
  Escape not, and the trait stays open under its new name. A delete asks
  first, names what uses it, and puts focus on the rule's name.
- **What it is for is drawn**, in a group named by its label, with
  "Edit what it is for" after it. Edit puts focus in the text, described
  by a line naming the markdown it takes; Done or Escape puts focus back
  on Edit.
- **Untested**: no screen reader; the keys only by tests and a headless
  browser.

### An actor's own blocks and events (ACTOR_BLOCKS_PLAN.md)

- **Look and Blocks are tabs**: the design system's `tablist`, each panel a
  `tabpanel` named by its tab. They do not move between tabs by arrow key,
  so each tab is a stop of its own. Noted, not changed.
- **A member is drawn as an image named by how it reads** ("when Text
  Input changed", "move the highlight by ⟨rows⟩"). The drawing is a
  read-only Blockly workspace, which brings focusable groups and roles of
  its own, so it is hidden and made `inert`. Each row's Edit and Delete are
  named for the reading. The row has no heading of its own; the image's
  name is what says which member it is.
- **An event's page takes focus on its heading** when it opens. A block's
  page is its workspace, with its design above it: focus goes to the
  design's heading when the design opens with the page (a new block, or
  one whose design is wrong), else to "Edit design". Going back,
  by the trail or Back, puts focus on the Edit it was opened from. A member
  deleted puts focus on the row that took its place, else on New event or
  New block. For these doors, the gap "a door that opens a file leaves
  focus behind" is closed.
- **The palette is a toolbar** ("Parts to add"): one stop, the arrows,
  Home and End move along it, and each chip is a button named for what it
  adds ("Add a number value", "Add a line break"). Dragging one onto the
  surface is the pointer's other way; the chip it carries is a picture,
  hidden from a screen reader, and dropping it says and focuses what
  pressing would.
- **The surface is an ordered list** ("Parts of heal"). Each chip's grip
  is a button named for the part, its place and its line ("rows, number
  value, part 2 of 5, line 1"), and "does nothing here" for a break that
  ends nothing; the text field beside it is labelled ("Word, part 1",
  "Name of number value, part 2"). Space or Enter on a grip picks the chip
  up (`aria-pressed`), any arrow moves it one place, Space drops it, Escape
  puts it back, and Delete removes it; one hidden sentence describes each
  grip with those keys. Dragging is never the only way (2.5.7).
- **Every add, move and removal is said** through the page's polite
  region, with the line ("Number added, part 5 of 5, line 2."); typing
  says nothing. dnd-kit keeps an empty live region of its own beside it,
  with its announcements silenced.
- **A problem is said where it is.** A value's is on its field
  (`aria-invalid`, and the message as its description: "Two values are
  called amount; rename one."); one of the whole design ("A design needs a
  word in it.") is an alert. Nothing is written until it is fixed.
- **Not by colour alone**: a value chip writes its type beside its name,
  with an icon, and a break that does nothing is named so as well as
  faded.
- **"Edit design" is a disclosure** at the end of the breadcrumb bar
  (`aria-expanded`, `aria-controls`): in the same place on every page and
  before the page in the tab order. Shutting the design, by it or by the
  design's "Close design", leaves focus on it. The design is a region
  named by its heading, before the workspace in the tab order. The
  workspace keeps a heading for a screen reader ("Block: heal by"),
  hidden from sight.
- **Delete is on each page** (November 2026), in the breadcrumb bar:
  "Delete block", "Delete event", "Delete step", "Delete tween". It asks
  first; a yes goes back to the Blocks tab with focus on the Edit that
  took its row, or on New; a no leaves focus where it was. A rule's step
  page has it too, and goes back to the rule or the trait that owns the
  step.
- **What it does is Blockly**, under a head that is the block itself. A
  value's getter is dragged out of the head's socket with a pointer; from
  the keyboard it is the Variables drawer's, as any local's is.
- **Untested**: none of this has been through a screen reader, and the
  keys have been driven only by tests and a headless browser, not by
  hand. Target sizes are the small IconButton's and the design system's
  small TextField; neither has been measured against 24 pixels.
  MEASURED (November 2026): the Blocks tab with a block on it, a new
  block's page with its design open and every kind of part added, and a
  new event's page all pass 2.5.8. The smallest are the palette's "Add a
  line break" (24 by 32) and the grips (32 by 32).

### Opening a Scroll View (ONE_WORLD_PLAN.md, step 8)

- **Opened by a button and closed by a button or Escape.** "Arrange what it
  holds" is a row of the Scroll View's inspector, and "Done" is in the
  stage's toolbar, in a group named "Inside ⟨id⟩"; both are said aloud
  when used. The arrow keys go round only what an open Scroll View holds.
- **What is outside it is shown faint, and that is all.** The stage is one
  canvas, so the dimming is visual only; the toolbar's group is what says
  a Scroll View is open. (1.3.1 Info and Relationships.)
- **Closed, a row below the window is reached by the arrow keys** and not
  by a pointer, as in the game, where the keyboard reaches a field
  scrolled out of sight.
- **Untested**: not through a screen reader, and the dashed edge and the
  window's foot have not been measured for contrast against the stage.
  MEASURED (November 2026): the blue (#4d9fff) is 6.65:1 on the backing
  inside, and the foot has the backing on both sides. Outside is the
  screen's background, which may be any color: on white the blue was
  2.72:1. The edge is now drawn over a dark line twice its width, as a
  dock zone's is, so one side of it clears 3:1 on any background.

### A name carried out of what declares it (EVENT_VALUES_PLAN.md)

- **The getter draws the name slanted, and carries a warning**:
  "amount is not known here." The style is visual only; the warning's
  text is what says it. (1.4.1 Use of Color does not apply: no color
  changes.)
- **Untested**: whether a screen reader reaches a block's warning, and the
  faint text's contrast against the getter's fill, which is lower than
  a working getter's by design.
  MEASURED (November 2026): white at 60% on the getter's fill was under
  4.5:1 on 42 of the 50 styles across the ten block themes, High
  Contrast's logic (2.60:1) among them, and no opacity clears Modern's
  location yellow. The name is no longer faint; slanted, with its
  warning, it still does not read as a working getter, and its contrast
  is the getter's own (see the chips, below).

### A hat's values as chips (VARIABLE_OWNERSHIP_PLAN.md, step 5)

- **A chip is taken with a pointer only.** Pressing one drags out a getter;
  there is no key that does it. The `+` on the same hat offers the same
  getters and is the keyboard's way to them, which is why the values stay
  there. (2.1.1 Keyboard, met through the `+`.)
- **A chip is drawn in its getter's colour with white text**, and says the
  value's name, so colour is not the only thing that tells it apart.
- **Untested**: the white text's contrast on each getter colour, and what a
  screen reader says of a chip inside the hat.
  MEASURED (November 2026), white on each getter's colour in every block
  theme. High Contrast, Protanopia and Deuteranopia pass (4.53:1 and
  up). The default, Modern, fails three of the five: logic 3.45:1, text
  2.91:1, location 1.50:1; Tritanopia fails two: logic 4.11:1, location
  3.46:1. The chip is not the cause: every block in these themes is
  white text on its style's colour, so the getters themselves fail
  alike, and so do other styles (an event hat's #00bc3e). The colours
  are the shared themes' (`@code-dot-org/blockly/themes`), used by every
  Blockly lab. Not changed here.

### `this actor` in a hat as a chip (EVENTS.md, "Whose event")

- **The picture says nothing.** The chip's words are `this` beside the
  actor's picture, and the picture has no text of its own, so a reader
  that reads the hat's fields hears `when this starts falling`. The
  `this actor` block's picture has its kind's name as alternative text
  (`actorAbout`); the chip's should say the same. Not done.
- **White on the actor colour** is the same pairing as every actor value
  block, with the same measured contrast (above). Not changed here.
- **Taking a block out of it is pointer-only**, as for a value's chip.
  The same hat's `+` offers `this actor` and is the keyboard's way to it
  (`eventActorToolbox`). (2.1.1 Keyboard, met through the `+`.)

### The effect picker's pictures (SHELL_PLAN.md, "Modes")

- **Decorative.** A row's picture has empty alternative text and the
  running canvas is hidden from assistive technology; the row's name is
  its accessible name, as before.
- **Motion follows pointing and focus**, one row at a time, and never
  starts with reduced motion asked for (`useEffectPreviews`). Focus moving
  through the list starts each row in turn. (2.3.3 Animation from
  Interactions.)

### Ordering an actor's effects (ACTOR_EDITOR_PLAN.md, "Effects")

- **Move up and Move down** beside Open and Remove are the keyboard's way
  and the single-pointer way (2.1.1 Keyboard; 2.5.7 Dragging Movements),
  shown when there are two or more. They are never disabled at an end,
  which would drop the focus; pressed there they say the effect is already
  first or last. A note above the list says the order changes the look.
- **Dragging is by the picture and name**, which are not a stop of their
  own: the buttons are, and dragging is never the only way.
- **Every move is said** through a polite region, whether made by the
  buttons or a drag ("Glow moved to 1 of 2."); dnd-kit's own announcements
  are silenced.

### Ordering a placement on its layer (the stage's Order bar)

- **What it is in front of is said, not shown.** The bar at the stage's
  top-left, present while something is selected, holds the words for a
  screen reader only ("Of the 3 it overlaps, in front of 2, behind 1"),
  counting only placements on its layer that it overlaps, which are the
  ones a step moves it past. Every move is said through the stage's
  polite region, by button or key.
- **Home, Page Up, Page Down and End** on the scene do what the buttons do,
  and each button names its key (`aria-keyshortcuts`). The buttons are
  never disabled at an end, which would drop the focus.

### A layer's depth (LAYER_DEPTH_PLAN.md)

- **Depth is an ordinary labelled number field** on the layer's page, with
  its meaning in the field's help text.
- OPEN: which layer an actor is on, and that `move ⟨actor⟩ to layer ⟨…⟩`,
  `move ⟨actor⟩ to ⟨actor⟩` or a teleport pad moved it, is not said to a screen reader while the game runs; a layer
  drawn smaller and slower is seen and not described.

### Pictures of places (THUMBNAIL_CACHE_PLAN.md)

- **The name is the field's text.** A `start scene` or `show screen` field draws
  the place's picture beside its name; the picture adds nothing a reader
  needs, and the name is what the field says. The picker it opens is the
  Scenes or Screens dialog, tiles that are buttons with the place's name.
- **Focus returns to the field** when the picker closes, chosen or
  canceled, so the keyboard carries on from where it was.

### A hat's menus as chips (EVENTS.md, "Whose event")

- **Still dropdowns.** The subject's and the carried actor's chips, and a
  filtered value's (`key ⟨space▾⟩`), are Blockly dropdowns: keyboard
  navigation reaches them and Enter opens the menu, as before. The
  value's own field is hidden, so it is no longer a stop of its own.
- **`this ⟨picture▾⟩` has the same gap** as the plain chip: the picture
  stands in for the words `this actor` and carries no alternative text of
  its own. Not done.
- **Taking a block out is pointer-only**; the hat's `+` offers the same
  blocks (`subject actor` or `this actor`, `object actor`, and each
  value's getter).

### An actor's drawing and steps on pages (DRAWING_PAGE_PLAN.md)

An actor's steps, their list and their page were removed in December 2026
(specs/ACTOR_STEPS_PLAN.md). The notes on them below describe a rule's
steps, which use the same list and page.

- **Every frame is a headed list on the Blocks tab**, as Events and Blocks
  are: each step a list item that says its name and its moment in words
  ("blink", "each frame, during react"), with Edit and Delete named for it
  ("Edit blink"). New step opens the new one's page; back puts focus on its
  Edit; a delete asks first and puts focus on the step that took its
  place, else New step.
- **A step's page is the rule's** (`StepPageView`): focus on its heading,
  the name a labelled field with Enter saving and Escape not, when it runs
  a labelled dropdown with the moment's summary below in words.
- **The drawing's page takes focus on its heading** ("Drawing: Ball"),
  with one sentence under it saying what the size means.
- **Its size is in sockets on the head**, which only Blockly reaches, as
  any block's socket is. There is no field outside the workspace for it.
  (2.1.1 Keyboard holds as far as Blockly's keyboard does.)
- **The Look tab's drawing controls are buttons and a sentence**: Edit
  drawing, Draw its own or Draw it, Draw as a ⟨Label⟩, and "Drawn as a
  Label is." as text. Giving up a drawing and choosing a picture over one
  ask first.
- **Draw as a ⟨Label⟩ removes the button that had focus**, so focus moves
  to Draw its own, which takes its place. Found writing this entry, and
  closed; seen in the browser. (2.4.3 Focus Order.)
- **Untested**: no screen reader; the keys only by tests and a headless
  browser.

### An actor's tweens on pages (TWEENS_AS_DATA_PLAN.md)

- **Named tweens are gone** (specs/ANIMATION_EDITOR_PLAN.md, step 5), and
  with them the Tweens list, a tween's page and `play tween`. A fade an
  actor keeps is one of its animations.
- **`play animation` lists other kinds' animations by name alone**, after
  the file's own: nothing says whose "Enters" a row is, and a name two
  kinds share is one row.
- **Untested**: no screen reader; the keys only by tests and a headless
  browser.

### Deleting a game-wide value (the Main Screen's inspector)

- **Each value has a Delete**, named "Delete ⟨value⟩" for a screen
  reader; its visible word is the start of that name.
- **The confirm is inline**, a group named the same, saying which files'
  code uses the value. Focus moves to Cancel, so Enter on a stray Delete
  deletes nothing.
- **After Delete, focus moves to New value**, since the field it came
  from is gone.
- **Untested**: no screen reader; seen by mouse and a headless browser.

### A scene's background color (LOOK_PLAN.md)

- **The same field the Main Screen's color is**, a text field labelled
  Background color and a swatch beside it. Emptying the field takes the
  color away; its placeholder says None.
- **Both swatches are named "pick background color"**, so a screen reader
  cannot tell the scene's from the screen's by the swatch alone; they are
  never on screen together.
- **Untested**: no screen reader; seen by mouse and a headless browser.

### Putting a kind down

- **Escape puts down the kind in hand**, from its tile or from the stage,
  where it is said ("Put down Coin"). Before, only a second press on the
  tile did, and the stage's Escape fell through to nothing.
- **Untested**: no screen reader; seen by keyboard in unit tests and by
  mouse in a headless browser.

### Properties and the Toolbox in the column (PROPERTIES_PANEL_PLAN.md)

- **Properties | Toolbox are toggle buttons with `aria-pressed`.** Nothing
  says the column's content changed when one is pressed. Whether that is
  enough is untested.
- **The chooser is a native select named "Properties of"**, its label
  hidden; a screen's column has a level-two heading in its place, its icon
  hidden from readers.
- **The column is before the scene in the page**, so Tab from the scene goes
  away from it. I on the scene moves focus to the selection's first button,
  and the canvas's name says so. Escape on the scene lets go.
- **The Toolbox is hidden, not removed**, so its filter is kept; while it
  is hidden its tiles are out of the tab order. The same for Properties.
- **Selecting is announced** through the scene's live region: the box as
  before and "Its properties are in the column beside the scene. I goes
  there, and Escape lets go."; on letting go, "The ⟨World, Scene, Screen⟩
  properties are back in the column beside the scene."
- **Untested**: no screen reader; the announcements are seen in unit tests.

### Picking a placement for the code (ACTOR_SUBJECT_PLAN.md)

- **Picking on the stage is by pointer only.** Typing is the keyboard's
  way: the name's input carries a native `<datalist>` of the ids, which
  browsers expose as a combobox, and completes to an id when editing ends.
  Escape cancels a pick from anywhere on the page.
- **The crosshairs button is named by its tooltip**, "Pick the actor on the
  screen" (`FieldButton`). Whether Blockly's keyboard navigation reaches it
  is untested.
- **The banner is a `status` region**, so its words are announced when the
  stage comes up; the stage's canvas takes the focus.
- **Nothing says where the focus went** on the way back to the code, and the
  block that was picked for is not focused again.
- **Untested**: no screen reader.

### The Rule Editor's panel as the Actor Editor's (RULE_EDITOR_PLAN.md, step 2)

- **A definition's summary both opens it and shows it**, so pressing it
  moves the main area too; a summary is not named as a button that does
  that. The shown one carries `aria-current="true"` on its name.
- **Focus** returns to a definition's summary as it returned to its name
  button. A property's Edit and Delete, and Add property and Add trait,
  put focus in the form and back on the button, as the Actor Editor's do.
- **The crossed-out eye** is an image named "Only this rule sets it", its
  tooltip the same words. It is not focusable, so its tooltip is a
  pointer's; a screen reader reads its name, and Edit shows the checkbox.
- **Untested**: no screen reader.

### A dark-theme and keyboard pass over the shell (November 2026)

Seen in a headless browser at 1500 by 1000, in the Dark theme, and walked
by Tab and the stage's keys. Not seen with a screen reader.

- **Dark theme:** the Actors bar, the column inspector, the folded
  inspector's head, the palette's ring on the kind in hand and the brush's
  ghost all read. The inspector over the scene was 92% opaque, and the scene's
  words showed through its fields; it is opaque now.
- **The dock zone has an edge.** Its tint alone measured 1.9:1 against the
  stage, under 1.4.11 Non-text Contrast's 3:1, and a screen's background
  may be any color. It is outlined blue inside near-black, so one of the two
  lines clears 3:1 against any background. The divider between docked sides
  measured 6.6:1, and the palette's ring 4.2:1 on dark and 4.5:1 on light
  (3.2:1 against its own fill).
- **Tab order** from the size fields: the palette's tabs, its tiles, Add New
  Actor, the scene, the scene's toolbar, the folded inspector's Show button,
  then the preview. With a placement selected, I on the scene reaches Back to
  the actors, and Tab goes through the inspector's actions, its fields,
  Dock and Undock, the Camera section and each trait group in turn, then
  back to the scene. Focus is visible throughout.
- **The trait groups arrive after the rest of the inspector**, once the
  game has described the kind. Until then the inspector says "Loading its
  traits…" where they will be, and the stage's announcer says when they
  have come. A kind the game cannot describe stays undescribed
  (`SceneEditor`'s `withAnswers`), so it says it is loading until it can.

### A keyboard pass over the rest of the editor (November 2026)

Walked by Tab, the arrows and Escape in a headless browser, in both
themes. Not seen with a screen reader.

- **The Actor Editor** has a stop for every control, in reading order, from
  Rename through the traits, the Look tab and the animation's keys to the
  preview, and focus is visible at each. The timeline's ring is drawn on
  the strip round the ruler that is the slider.
- **Look and Blocks are two tab stops**, not one moved between by the
  arrows as a tab list is meant to be: the design system's `Tabs`, so its
  fix is there.
- **The Pictures, Backgrounds and Themes menus** open on Enter with focus
  on the first item, move by the arrows, wrap, and give focus back to
  their button on Escape. The item with focus is marked by a 12% gray,
  about 1.3:1 against the menu. That is visible, which 2.4.7 asks, and
  short of the 3:1 that 2.4.13 Focus Appearance (AAA) would.
- **Every MUI menu is white in the Dark theme**: the brand's MUI theme has
  no dark palette (`getMuiThemeForBrand`), so it is the design system's
  in every package, not World's alone.
- **Rules in Play** holds focus inside, and gives it back to the Rules
  button on Escape. Each Remove now names its rule, as Open and More did;
  pressing it puts focus on Cancel, the safe answer, and Cancel puts it
  back on Remove. Before, both buttons were taken from under focus.
- **The sound library** opens on Upload a sound…, and each sound is two
  stops: Play, and Choose, a toggle that Use this sound then takes. Choose
  was named only for the sound, and said nothing of choosing.

### A target-size pass (November 2026)

- **Measured in the browser** against 2.5.8 Target Size (Minimum), with
  its spacing exception: a target under 24 by 24 passes if a 24-pixel
  circle on its centre meets no other target and no other such circle.
  Over the Main Screen, the palette with a tile in hand, a selected
  placement, the layer strip, the Actor Editor, and its Effects tab with
  an effect added. Labelled checkboxes are measured with their labels;
  links inside a sentence are exempt; Blockly's SVG is not measured.
- **The scene editor passes.** Its only small controls are labelled
  checkboxes, and the demo's own project switcher, which a learner never
  sees.
- **An animation's keys were 14 pixels square**, and the key at 0 s on
  the first track failed: the ruler above was within its circle. A key
  is now a 24-pixel button, the track's height, with the same diamond
  drawn in its middle.
- **Blockly's own targets are not covered**: a block's fields are drawn
  at the workspace's zoom.
  MEASURED (November 2026) on nine workspaces (actors' code in
  Platformer, Jetpack, Meteors and the Interface Kit, and a rule's
  block): every dropdown, text field and hat button is 20 pixels tall
  (22 for a few), so under 24, and every one passes by the spacing
  exception: no two are within 24 pixels centre to centre. A block that
  holds a field is not counted as crowding it.

### Locks on withheld controls (KINDS_FROM_THE_SCENE_PLAN.md, ENHANCE_GATE_PLAN.md)

- **A withheld control in the scene editor keeps its tab stop and its name**
  (`aria-disabled`, not `disabled`) and is described by a hidden note,
  "Unlocked by:" and the lesson, or "Not unlocked yet". The note used to
  be visible text beside it; it is now the tooltip, shown on focus as on
  hover. The lock badge is `aria-hidden`: the description says it.
- **Pressing it opens a popover** (`role="dialog"`, "Locked") with the
  sentence and Go to lesson. Focus goes to the popover and comes back to
  the control on Escape. Focus lands on the popover itself, not on Go to
  lesson, so a screen reader reads the sentence first; Go to lesson is
  one Tab on.
- **A locked enhancement row is a disabled checkbox and a lock image**
  named by the sentence. Neither takes focus, so the sentence is also in
  the row's What it does panel, which its chevron button opens.
- **The lock is not dimmed; the control is.** Measured on the inspector's
  Code, the icon is 6.4:1 on white and 12.9:1 on the dark theme's
  #121212, and dimmed to 0.55 it is 2.4:1 and 4.6:1. Inactive controls
  are exempt from contrast, but the lock, which says why, is drawn in the
  button's colour at full strength (6.4:1, 12.9:1); only the icon, or Add
  New Actor's words, is dimmed.
- **The popover is white in the dark theme**, as is every MUI `Menu` and
  `Popover` in the lab (the "⋯" beside the scene's name among them). Their
  palette comes from `getMuiThemeForBrand` (component-library), which
  takes the brand and not the Light or Dark setting. A fix there would
  serve every lab that uses it.
- **Untested**: no screen reader. The tests pin the attributes and the
  popover; a keyboard walk was done in a browser on the inspector's Code.

### The color picker (COLOR_PICKER.md)

- **One picker for every color**, with named swatches as one
  radio group (arrows move and choose), the color range as a slider
  (left and right the hue, up and down the lightness), an opacity
  slider for a color with one, and a hex box whose error is said and
  tied to it. Outside blocks a color is a labelled text field holding
  the hex, with its own error said and tied to it, and a swatch button
  after it in the tab order that says its color and opacity ("Pick
  Paper: #fff7e000, 0 percent opaque"), opens a labelled dialog holding
  focus, and takes focus back on Escape.
- **The range is two dimensions announced as one**: its value is the
  hue, and the lightness is only in its value text. The hex box is the
  exact way in.
- **Untested**: no screen reader; seen by keyboard in unit tests and a
  headless browser.

### The World's layers (WORLD_LAYERS_PLAN.md)

- **A layer's page is a Toolbox page button**, named "⟨name⟩ layer",
  and its column head says "Modifying ⟨name⟩ layer". Main alone has
  none: its Layer properties lands on the Scene page, and nothing on the
  strip says so beforehand.
- **The page's two owners are two headings**, On this scene and On every
  scene, so a reader moving by heading hears which fields change one scene
  and which change all of them.
- **The strip's Layer properties button is an icon**, named in words for
  a reader and as a pointer's tooltip, as the strip's others are.
- **Remove layer asks first** in the lab's own dialog, saying how many
  scenes lose something, with Cancel to keep the layer and the strip's
  selection where it was.
- **Untested**: no screen reader; seen by mouse and a headless browser.

### An animation's tracks (ANIMATION_EDITOR_PLAN.md, steps 2 and 3)

- **Animations is a tab**, between Look and Blocks, in the tab list they
  were already in.
- **Each track's row is a group named for the track** ("Drawn scale",
  "Glow: strength"). Its field is the panel's field for the same property, named
  as the panel names it ("Strength"); a point's two boxes are named "X"
  and "Y", in sight, and the group says which point. The name is drawn
  once, beside the field; the field's own label is kept for a reader and
  clipped from sight. An on/off track's box is named "On". What is said
  under the name, that its value is between keys, held from the last, or
  before the first, is the group's description and not the field's. A
  number with bounds has a slider and a number box of one name.
- **A trait's angle or vector is a dial**, as in the panel; the dial
  holds an angle from 0 to 360 degrees.
- **Key here and Remove are icons**, named for their track ("Key Drawn
  scale here", "Remove the Drawn scale track"). Key here is disabled where a key
  already is.
- **A track is added from the panel alone** (step 11): there is no Add
  track button. The panel comes before the tracks in reading order, so
  the way back from an empty animation to Animate is backwards through
  the page; the empty animation's text says where to look. Animate
  appears and goes with the tab and the chosen animation, unannounced.
- **The Look group** is an accordion like Self. Picture is text and a
  button, with no field.
- **A panel field says which animations move it**, as a button for each
  under the field ("Fade out moves this", named "Show Jumps: jump
  strength in the Fade out animation"). It opens the Animations tab on
  that animation and moves focus to the track's field. With an animation
  open, a field it may move has a button, "Animate in Fade out", which
  adds the track and moves focus to it. Neither is announced.
- **Removing a track moves focus nowhere**: the row and its buttons are
  gone, and focus falls to the page.
- **Add New Animation is a menu button**; each item's name is what it
  starts as and then the line saying what that does, read together.
- **Enter in a dialog of the lab no longer presses what gets focus when
  it closes** (`labs/base`, `useKeyboardTrap`). Before, confirming a name
  with Enter opened Add New Animation again.
- **A percent is said in the field's label**, not beside the number.
- **The blocks that play an animation are drawn**, in a region named for
  the animation ("Flash in code"). Each picture is one image named by its
  words ("play animation Flash on this actor"); the copy inside it does
  not respond to input and cannot be focused.
- **The preview is one image**, named for the actor, the animation and
  the playhead ("Coin, Main at 0.5 seconds"). An effect in it is drawn
  once and does not move for a reader who asked for reduced motion. What
  the picture shows is not said in words.
- **A key's ease is a select and its start a checkbox**, named "Then
  moves" and "From wherever it is" and not for their track: the track is
  said by the group they are in, which a reader moving by form control
  may not hear.
  They appear and go as the playhead moves on and off a key, with nothing
  announced. A field disabled by the checkbox shows what the actor starts
  with, and its row's description says why.
- **Stays when it ends is a checkbox**, disabled while Loop is ticked. The
  line that says why, and what playing the animation will do, is text
  after the row and is not tied to the box (`aria-describedby`), nor
  announced when it changes.
- **Untested**: no screen reader; seen by mouse, unit tests and a headless
  browser.

- **Speech Bubbles** (specs/ENHANCEMENTS.md, "Saying things, in a
  bubble"). What an actor says is drawn text on the game's canvas and is
  said to nobody: no live region carries it, so a screen reader's user
  does not learn that anything was said. The Speech Box has the same gap.
  A bubble lasts the seconds it is given and cannot be held open or read
  again, which fails a slow reader; nothing pauses or repeats it. It is
  kept inside the view where the camera is level and unzoomed, and can be
  cut off otherwise. Its ink
  on its paper is #1c1c28 on #ffffff, which passes for contrast.

- **The starter mode's stage** (specs/STARTER_MODE_PLAN.md). The choices
  bar is a named group of ordinary buttons, reached by Tab after the
  stage; nothing moves focus to it when a placement is selected, and no
  key on the stage stands for a choice. Size and Facing say which is
  picked; a size that is none of the three says nothing is. Turn, To
  front and To back say what happened through the stage's announcer. The
  scene strip is a navigation landmark of buttons, the current one marked
  `aria-current`. The stage's spoken name says what a starter level's
  keys do. Not tried with a screen reader.
  With nothing selected the bar is the scene's, a group named "Change the
  background": the Background dropdown and the Color swatch are labeled
  for a screen reader though their visible words are separate text; the
  swatch says the color it holds as hex, and it is the only way in.
  Scene size is a named group of the design system's segmented buttons, and
  a size picked is said through the stage's announcer ("Scene is now 20 by
  20 tiles"). A
  background brought in by Get more… is chosen without being announced.

- **Building a picture from words** (specs/BUILD_FROM_WORDS_PLAN.md). The
  word chips are Quest Builder's: each set of words is a named group of
  toggle buttons, a chosen chip has a Remove button named for its word, and
  a status line says what a press added or removed. Words can also be
  dragged onto a chip, which has no keyboard equivalent beyond pressing the
  word. What to make is a row of buttons. A built picture is an image named
  by its words; a playing character is an element with role `img`, its
  pose's caption hidden. A status line says when a picture is being made
  and when it is ready, and focus moves to the pane when either happens.
  The rating is a named group of two pressed-state buttons and a Dismiss;
  its question is the design system's dialog of checkboxes. Behind the
  scenes and How AI made this are the design system's dialogs; the latter
  says its step aloud. A failed build is an `alert`. Not tried with a
  screen reader.

- **The starter mode's bar for what is put down**
  (specs/STARTER_MODE_PLAN.md). A group under the stage named "How Hero
  is put down": Size and Facing as groups of buttons with the picked one
  pressed, and Turn, which announces the angle. Nothing announces the
  size or facing when an actor is placed by key. The bar comes after the
  stage in tab order, so a keyboard user leaves the canvas to reach it.
  Not tried with a screen reader.

- **An event's subject name** (specs/STARTER_MODE_PLAN.md). A text field
  on a trait's event page, labeled by its visible question, with the
  default `subject actor` as its placeholder, which a screen reader may
  not say. Saved on each keystroke, as What it is for is.

- **The starter mode's camera card** (specs/STARTER_MODE_PLAN.md). The
  game card's, named Camera, its icon hidden. The Camera button is in the
  Tab order after New actor only while the scene is bigger than the viewport;
  nothing announces its coming or going when the scene size changes.

- **The starter mode's card** (specs/STARTER_MODE_PLAN.md). A labeled
  section. Its pen is a button named "Rename ⟨name⟩" that says it opens a
  dialog. What the actor can do is a named list, each line with a button
  named "Take away ⟨verb⟩". Add says it opens a dialog. In the dialog each
  tile is a toggle button named by its sentence and its line; its picture
  is hidden from a screen reader, and plays on hover, focus or when
  picked, and not at all for a reader who asks for less motion. A tile
  picked by keyboard needs Tab on to Add; a double press adds, and has no
  key. Giving or taking a verb restarts the game and says nothing, and
  taking one away drops focus, since its button is gone. A held verb's
  list of whom is a select named by its question ("Chases whom?"), with no
  visible label; choosing from it restarts the game and says nothing.
  Change picture
  and New actor each say they open a dialog, and those dialogs are the
  full lab's, with the gaps recorded for them. Not tried with a screen
  reader.

- **The starter mode's code** (specs/STARTER_MODE_PLAN.md). Scene and
  Code are the design system's segmented buttons, as the full lab's Editor
  and Code, in the head of a panel whose heading is Workspace. Choosing
  one replaces the editor and moves no focus. Undo and Redo in that head
  are named buttons; over the code nothing announces what a step undid,
  as the scene's do. A held verb's setting is a select named by the verb
  and the setting, "Chases Hero: Speed". The
  workspace is the lab's, with the gaps recorded for it. The dashed "+ Add
  Event" outline is an SVG group with the button role, named Add Event, in
  the Tab order after the blocks, and opens on Enter or Space as the "+"
  does; its words are hidden from a screen reader under that name. Its
  outline is #9aa0a6 on white, under 3:1 against the workspace; the words
  carry it. Not tried with a screen reader.

- **The starter mode's game card** (specs/STARTER_MODE_PLAN.md). The same
  section, named "The game", with its list named "The game’s rules". A
  rule something needs keeps its Take away button, disabled, with who
  needs it as the button's description and tooltip. A setting's visible
  label ("Speed:") is hidden from a screen reader, which hears the select's
  own name, "Falls: Speed".
  It takes the actor's card's place when the actor is put down, and
  nothing says so; The game, the button that puts the actor down, is
  removed as it is pressed and drops focus. The Banner's YOU WIN and GAME
  OVER are drawn on the game's canvas and are not spoken. They are white
  with no panel behind, so their contrast is the level's floor's.

### Channels (CHANNELS_PLAN.md)

- **A channel is never color alone.** Each of the palette's six has a
  symbol drawn inside its swatch (triangle, circle, star, square,
  diamond, heart) and a name said aloud (Red, Blue, Yellow, Green, Sky,
  Pink). The colors are Okabe and Ito's, chosen to stay apart under the
  common color-vision deficiencies, and a symbol is drawn dark on the
  light ones.
- **The swatch on the stage is not reachable by keyboard**, being drawn
  on the canvas. The card's `Channel` dropdown, for the placement
  selected, is the keyboard's way, its items the channels' names; a
  color off the palette is named by its hex. In the full lab the
  inspector's channel field is.
- **The palette a swatch opens is a menu of radio items**, named
  "Channel", each by its channel's name, the one the placement is on
  checked.
- **The lines between placements on a channel have no text**, nor
  their arrowheads, which say which way it carries. They are a picture of
  what the swatches and dropdowns say, and of what the abilities' names
  say about direction. OPEN: a reader has no
  way to ask which placements share a channel short of visiting each.
- **A lever and a pad are worked by the game's action key**, E unless
  Input's `action key` says otherwise: one key to rebind for a learner
  who needs another. The starter card says E and does not yet offer a
  change.

### The gamepad (GAMEPAD.md)

- **A second way to play** for a learner who cannot hold keys easily, or
  who has no keyboard: each button holds its key for as long as it is
  held, by a pointer, a touch, or Enter or Space on it.
- **Real buttons, named for what they do**: "Jump, Space", "Action, E",
  "Left Arrow"; the arrows in a group named "Arrows", the two in one
  named "Buttons", the whole a region named "Gamepad". An arrow the game
  does not read is disabled. The two buttons are told apart by shape as
  well as color (a triangle, a circle) and are named by what they do.
- **The layout menu** is a menu of radio items named for each layout
  ("D-pad on the left"), opened by a labelled "Gamepad" button.
- **The joystick takes no keyboard**: it is a pointer's and a finger's.
  A keyboard or a switch user chooses a D-pad layout, whose arrows are
  buttons.
- **A pointer press takes no focus**, so the keyboard stays on the game.
- OPEN: a screen reader can press them but cannot see what the game did;
  the game itself says nothing to one (specs/UI_ACTORS.md).
- OPEN: the buttons are 32 pixels in the cross and 48 round, which meets
  the target size floor; the dimmed arrows' contrast is below it, as a
  disabled control's may be.

### Button prompts (ACTION_PROMPTS.md)

- **The key and its button, together**: the keycap in the game names the
  key, and the gamepad's Action button glows at the same moment, so a
  learner who plays with the gamepad learns which button the prompt
  means.
- **Named, not only lit**: the Action button's name gains ", ready"
  while a press would do something. The glow is a color and a ring, and
  a steady one under reduced motion.
- **The game's to turn off** ("Hides button prompts"), for a learner who
  finds a prompt in the scene distracting.
- OPEN: a screen reader is not told when the button becomes ready; the
  name changes, but a name change is announced only on focus.
- OPEN: the keycap is drawn in the game, so it is as invisible to a
  screen reader as the rest of the game is (specs/UI_ACTORS.md).

### Event dropdowns by trait (EVENT_TRAITS.md)

- **Shorter menus**: an event's kind menus list only the kinds that can
  take part, which is less to read through with a screen reader or a
  switch.
- **The reason in words**: a hat naming a kind without the trait says
  which trait is missing, in Blockly's warning, as text.
- OPEN: Blockly's warning is an icon to open; a screen reader is not
  told one appeared.

### A kind waiting on another (EXPECTS_PLAN.md)

- **The mark** is a button of its own after the tile, named with the
  kind and what it waits for; dark on amber, well over 3:1 against the
  palette.
- **The question** is a dialog with tiles that are toggle buttons
  (`aria-pressed`), as the starter verb dialog's are.
- **The card's note** repeats the mark in text, so it is not color or
  icon alone.
- OPEN: the prompt that opens on its own after an ability is given moves
  focus into a dialog the learner did not ask for; nothing says why
  before it opens.

### A starter game's opening (STARTER_OPENING_PLAN.md)

- The kinds of game are a radio group, "Kind of game", of three buttons.
  Each is a tab stop; the arrows do not move among them. OPEN: a radio
  group is expected to take one tab stop and move by the arrows.
- The chosen kind's name and three points are text in a live region, so
  choosing one says them. The recorded preview beside them is hidden
  from a screen reader and holds on its first frame under reduced
  motion.
- A question about the player is a dialog whose title is the question,
  answered by Yes and No. Its close button is named "Skip the rest".
- The Add list's headings are `h3`, and each list under one is named by
  its heading. "More abilities" is a button that says whether it is
  expanded.
- OPEN: the opening appears on its own when a new project loads, and a
  question about what the Hero waits on may follow the last answer.
  Nothing says beforehand that either will.
- Not tried with a screen reader.

## Not yet done for any phase

- A screen-reader pass through the shell: the breadcrumb, the palette,
  the switcher, the toolbar, the Actor Editor, docking, and the doors to
  each kind of file.
- Keyboard focus coming back from the sound library to the block whose
  dropdown opened it, which the pass above could not reach.
  CLOSED, by trying it (November 2026): the arrows reach a `play sound`
  block's dropdown, Enter and End reach "(import…)", and Enter opens the
  library. Escape, or choosing a sound and Use this sound, puts focus
  back on the dropdown, which then says the sound chosen ("dropdown:
  jump"). Opened by a pointer, Escape puts focus on the block. Not by a
  screen reader. The same holds, by the same keys and Escape, for "add
  actor", "show screen", "add effect" and "set background"; "set
  sprite", whose dropdown opens a picker of its own, was not reached.
  CLOSED for "set sprite" too (November 2026), on the Pilot's code in
  the Jetpack project: Enter on its field opens "Choose a picture", and
  Escape, or a picture chosen by Tab and Enter and then Use this picture,
  puts focus back on the field, which says the new picture ("dropdown:
  wall"). The picker opened with focus on Import, ahead of every picture;
  it now opens on the picture the field holds, which is the one marked
  pressed. Each picture is named by its file name ("wall.png"), and a
  sheet's cells by file and cell ("coinSpin.png, cell 3").
  The pictures were a tab stop each, 36 of them in Jetpack ahead of
  Cancel. They are now one, as the icon picker's are: the arrows move
  among them, up and down by where each is drawn, and Home and End go to
  the first and the last. Import and the other ways to get a picture keep
  a tab stop each.
- **Kart's standing pictures** (specs/KART_PLAN.md). Each coin and
  spike on the track has a second actor, its picture, so anything that
  lists the game's actors lists each twice, once unseen. The layer
  inspector's order is a labeled checkbox, "Lower in the view is in front".

## Blocks that name the wrong kind of actor

BUILT with `blockly/memberTraits` (specs/EVENT_TRAITS.md, "Blocks").

- The warning is Blockly's warning icon and bubble, as for an event hat:
  reachable by Blockly's keyboard navigation, not announced when it
  appears.
- OPEN: a kind left out of a dropdown is simply absent. Nothing says why
  the Wall is not offered to someone who expects it.

## Quests (specs/QUESTS_PLAN.md)

- A quest unlocking, a step of the active quest ticking or unticking, and
  a quest completing are said in a polite live region.
- The tab's badge is a dot; its words ("1 new", "1 reward") are in the
  tab button's name.
- A step is done or to do by an icon and by hidden words, not by color.
- The completed quests are disclosure buttons; the active quest's strip
  is one too.
- OPEN: a step that needs something to happen in the game can only be
  ticked by playing it. A learner who cannot play has no other way.
- OPEN: the strip's step list opens over the game and does not close on
  Escape or when focus leaves it.
- OPEN: steps of a quest that is not the active one tick in silence.

## Effects in the simple lab (2026-12-13)

- Less motion is taken from the browser's `prefers-reduced-motion` only.
  A viewer cannot ask for it in the lab, and cannot refuse it there.
- A flash is rate-limited for such a viewer, not dimmed.
- A project's own effect that moves is drawn unless its file says
  `motion`; nothing in the effect editor sets it.
- The Effect choices on a card and beside Background are named dropdowns.
  What an effect looks like is said nowhere in words.
- **The effect chooser** (`play … on …`, a kind's effect, a scene's
  effect; the last two are buttons named "Effect: Glow", "Scene effect:
  None"): a dialog of buttons, each named
  by the effect and its description; a locked one says which quest pays
  it and is `aria-disabled`, still focusable. OPEN: the preview is a
  picture only, and nothing says in words what a play looked like beyond
  the description. For a viewer who asks for less motion no row plays;
  the stills stand.

## The simple lab's background chooser (2026-12-14)

- **A grid of pictures, each a button named for its background.** Reached
  and chosen from the keyboard: a tile is pressed, then Choose. The names
  of stock backgrounds are made from their file names ("Desert road"),
  which say what a picture is of and nothing more.
- **Gap: a background the learner uploaded or drew is named for its
  file**, which is whatever the upload was called.
- **Gap: nothing says a stock background is being fetched** beyond the
  Choose button reading "Adding…".

## Building a background from words (2026-12-14)

- **The builder is the one the picture picker already uses**, in a dialog
  of its own; its gaps are the ones recorded for it above.
- **Gap: the background chooser closes while the builder is open and opens
  again if nothing is kept**, and focus is not sent back to the Build from
  words button.

## Reordering scenes in the simple lab (2026-12-14)

- **Two buttons under the scene on the stage** move it a place earlier or
  later, named for the scene ("Move Level 2 earlier"). Dragging is the
  pointer's way and has no keyboard form of its own.
- **A status line says where the scene now is** ("Level 2 is now scene 3 of
  3."), heard and not seen.
- **Gap: only the scene on the stage has the buttons**, so moving another
  from the keyboard means opening it first.
- **Gap: the mark for where a dragged scene would land is a colored edge**,
  with nothing said.

## Pictures from words, without a Generate button (2026-12-14)

- **The picture's arrival is said**: a status line reads "Picture 3 of 8 is
  showing." when one arrives and as the arrows step through them.
- **The arrows are buttons**, "Previous picture" and "Next picture".
- **Gap: a picture changes when a word does**, without being asked for. The
  status line says so, but nothing warns of it beforehand.
- **Gap: the pictures differ only to the eye.** Each has the same words for
  its name, so a screen reader hears no difference between picture 3 and 4.

## A background's distance, and the camera's zoom (2026-12-14)

- **Distance is three buttons in a named group**, "Background distance", and
  Zoom a labeled dropdown on the camera's card.
- **Gap: both change only what is seen.** Nothing is said of what Near or
  Zoomed in did, and a learner who cannot see the game has no account of it.
- **Gap: Distance comes and goes** with the scene's size and the camera's
  zoom, with nothing said when it does.

## Icons on the starter's drawers (2026-12-14)

- **The icons are decoration.** Each is a glyph in an empty element before
  the drawer's name, which is still what a screen reader says.
- **Gap: not checked** that no screen reader speaks the glyph's private-use
  character.

## Hints over actors (2026-12-15)

- **Gap: drawn in the game only.** `show ⟨Key⟩ over ⟨Door⟩` puts a picture
  in a bubble over the door, and nothing is said: a screen reader hears no
  "Door needs a Key". It wants the spoken form the button prompts also
  lack (specs/ACTION_PROMPTS.md), said when a hint appears.
- **Gap: a picture alone.** A learner who cannot tell the Key's picture
  from another's has no name beside it. The kind's name, under the
  picture or for a screen reader, is the fix.
- **The fade is short** (a quarter second in and out) and not yet held
  steady under reduced motion.

## Scene changes (2026-12-15)

- **Said:** a scene change is spoken politely, "Now in ⟨scene⟩", from a
  hidden status beside the game. Not on the game's first scene.
  `specs/SCENE_TRANSITIONS_PLAN.md`.
- **Less motion:** Iris Close and Iris Open are drawn as a plain dim to black
  and back, for as long, so code waiting on them runs when it would have.
- **Gap: the effect editor's pointer-following preview** has no keyboard
  way to move an actor setting's place; it stays at the middle.

## Routes in the scene editor (2026-12-15)

- **Keys:** P takes a route point in hand and each change is announced
  ("Point 2 of 3", "added", "removed", where it moved to). Shift and an
  arrow, Insert, Delete and Escape act on it.
- **The canvas's spoken name** says what the route keys do while the
  selected actor has a route, and nothing about them otherwise.
- **Gap: the line and squares are one color** (light blue), with the held
  square white. No pattern tells a held point from another for someone who
  cannot tell those apart; the announcement does.
- **The full lab's inspector** lists every point as two labeled number
  fields, so a route can be built without the canvas.

## The Actor Creator's three steps (2026-12-16)

- Each ability row is a button named for what it does ("Add: Chases",
  "Take off: Chases"), and each move is said in a polite live region.
- A row that asks whom lands with its question focused; otherwise focus goes
  to the heading of the list the row left, so a keyboard user is not dropped
  to the page.
- **Gap:** the pixel editor inside step 3 is as accessible as the image
  editor it is (keyboard drawing is not offered there either).
- **Gap:** step 1's tiles name an actor by its name only; the picture is not
  described.

## How does it work? (2026-12-16)

- Each card's book button is named for its ability, "How does Collects
  things work?", and says it opens a dialog. The dialog is named "How it
  works"; its title names the rule. Escape closes it.
- **Gap:** focus is not placed on the opened page's heading, and on close it
  returns to wherever the dialog's library puts it, not to the button or the
  block that opened it.
- **Gap:** the block item is reached only by the block's context menu, which
  Blockly's keyboard navigation opens; it has not been tried by keyboard.
- The button beside a selected block is a page button, reached by Tab, and
  outside Blockly's own keyboard navigation; as the book alone it keeps its
  name, "How does this work?", and a tooltip. **Gap:** a block selected by
  keyboard has not been tried, nor whether Tab from the workspace reaches the
  button before the rest of the page.

### New blocks dialog (specs/NEW_BLOCKS.md)

- The dialog is labeled by its heading. Each drawer is a section labeled
  by its "In ⟨drawer⟩" heading, and its new blocks are a list.
- Each block picture is `role="img"`, named by the drawn block's own words
  (Blockly's `toString`, with a field and the socket it stands in said
  once): "when this actor collects actor".
- "Show me" buttons are named "Show me ⟨drawer⟩". The drawer opens with
  focus on the toolbox and the first new block ringed, as a callout's
  reveal does.
- The sheen is decoration; it runs once and not at all under reduced
  motion.
- GAP: the pictures' names say a menu's current choice ("actor") without
  saying it is a menu; the drawer itself is where a block can be used.

