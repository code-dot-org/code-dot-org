// The projects the demo can load, one per thing worth showing.
//
// A lab is only as demonstrable as the projects it can be pointed at, and until
// now it could be pointed at one: the starter. Everything else — a breakout
// board, a meteor field, whatever the next rule needs to prove itself —
// lived as a temporary edit to `constants.ts` that had to be reverted before
// committing. Which means it was written once, verified once, and thrown away,
// and the next person to touch that rule wrote it again.
//
// So they live here, named, and the demo picks one (src/main.tsx). The same
// catalogue the mock API serves, so a scenario a person can select is a
// scenario a test can activate by tag.
//
// A scenario is a PROJECT and its instructions, nothing else. It says what a
// learner would have on screen, not what the lab does with it — the level
// properties around it are the same for all of them and are written once, in
// ./index.
//
// This is the interim shape, deliberately matching what `packages/users` does
// for account scenarios: a tag list, a record keyed by it, and a dropdown in
// the dev host. What it wants to become is a resource-panel tab that can also
// create and edit these, at which point the catalogue stops being a source file
// and this module becomes its seed.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {importStockActor} from '../actors/importStockActor';
import {stockActorById} from '../actors/stock';
import {
  buildProject,
  DEFAULT_PROJECT,
  gameScreen,
  type ProjectSpec,
} from '../constants';
import type {WorldLevelData} from '../levelData';
import {TILE_SIZE} from '../runtime/viewport';
import {importStockScene} from '../scenes/importStockScene';
import {stockSceneById} from '../scenes/stock';

import {notesApp} from './app';
import {BREAKOUT_SPEC} from './breakout';
import {COLLECTOR_SOURCE} from './collector';
import {DEPTHS_SPEC} from './depths';
import {FLAPPY_SPEC} from './flappy';
import {interfaceKit} from './interfaceKit';
import {JETPACK_SPEC} from './jetpack';
import {KART_SPEC} from './kart';
import {MANY_SCENES_COUNT, MANY_SCENES_SPEC} from './manyScenes';
import {METEORS_SPEC} from './meteors';
import {NOVEL} from './novel';
import {SOKOBAN} from './sokoban';
import {TAPPER_PROJECT} from './tapper';

/**
 * Every scenario's tag, in the order the switcher offers them.
 *
 * The tag is also the channel id the studio route carries
 * (`/projects/world/<tag>/edit`), so it is url-shaped: lower case, hyphens.
 */
export const WORLD_SCENARIO_TAGS = [
  // `simple` rather than `platformer`, which is what the switcher calls it.
  // The tag is the channel id a studio route carries, and this one has been
  // that since before the catalogue existed; renaming it would break the links
  // people already have for the sake of a tidier list.
  'simple',
  'breakout',
  'meteors',
  'flappy',
  'jetpack',
  'depths',
  'kart',
  'tapper',
  'sokoban',
  'novel',
  'interface',
  'app',
  'empty',
  'many-scenes',
  'starter',
  'starterNew',
] as const;

export type WorldScenarioTag = (typeof WORLD_SCENARIO_TAGS)[number];

/** The scenario the demo loads when nothing says otherwise. */
export const DEFAULT_SCENARIO_TAG: WorldScenarioTag = 'simple';

export interface WorldScenario {
  /** What the switcher shows. Title case, a few words. */
  name: string;
  /** What this one is FOR — the switcher's subtitle, and the reason it exists. */
  description: string;
  /** The project a learner opens into. */
  source: MultiFileSource;
  /** The level's instructions panel, as markdown. */
  instructions: string;
  /**
   * What this level says about the editor, if anything (../levelData).
   *
   * Everything in it is a teaching decision rather than a preference, which is
   * why it is a level's to make and not the lab's. Omitted by a scenario that
   * wants the editor's defaults, which is most of them.
   */
  levelData?: WorldLevelData;
}

/**
 * An empty app: a Main Screen with nothing on it and no Viewport, which the
 * two apps write their screens into (specs/SCREEN_SCENE_PLAN.md), and a test
 * about an actor or a rule its level.
 */
const EMPTY_APP_SPEC: ProjectSpec = {
  folders: [
    'rules',
    'screens',
    'actors',
    'sprites',
    'backgrounds',
    'scenes',
    'effects',
  ],
  files: {
    main: {
      name: 'main.screen',
      language: 'screen',
      contents: JSON.stringify({type: 'scene', name: 'Main', actors: []}),
      folderId: 'screens',
      active: true,
      open: true,
    },
  },
  open: ['main'],
};

/** The empty app as a project: what a test writes a screen of its own into. */
export const EMPTY_APP_PROJECT: MultiFileSource =
  buildProject(EMPTY_APP_SPEC).source;

/**
 * An empty game: a Main Screen whose Viewport shows an empty level
 * (specs/SCREEN_SCENE_PLAN.md). What a learner starting from scratch sees.
 *
 * The folders are there and empty on purpose — the same ones the starter
 * has, because a folder is what gives a file its meaning here (an image under
 * `backgrounds/` is a backdrop, one under `sprites/` is not), and a learner
 * starting from nothing should not have to know that before they can upload a
 * picture.
 */
const EMPTY_SPEC: ProjectSpec = {
  folders: [
    'rules',
    'screens',
    'actors',
    'sprites',
    'backgrounds',
    'scenes',
    'effects',
  ],
  files: {
    main: {
      name: 'main.screen',
      language: 'screen',
      contents: gameScreen('My Game'),
      folderId: 'screens',
      active: true,
      open: true,
    },
    level: {
      name: 'main.scene',
      language: 'scene',
      contents: JSON.stringify({type: 'scene', actors: []}, null, 2),
      folderId: 'scenes',
    },
  },
  open: ['main'],
};

/**
 * A project with the stock Viewport its Main Screen shows the level in, and
 * the rules the Viewport requires (specs/SCREEN_SCENE_PLAN.md).
 */
const withViewport = (source: MultiFileSource): MultiFileSource =>
  importStockActor(source, stockActorById('viewport')!).source;

export const WORLD_SCENARIOS: Record<WorldScenarioTag, WorldScenario> = {
  simple: {
    name: 'Platformer',
    description:
      'The starter project: gravity, arrow keys, and a room with coins to ' +
      'collect — two on the floor and one that has to be jumped for — a ' +
      'score to reach, and something walking about that will damage you.',
    source: DEFAULT_PROJECT.source,
    instructions:
      '## World Lab\n\nBuild a game in code. The level is `scenes/main.scene`, ' +
      'shown on the Main Screen; the actors are under `actors/`.\n\n' +
      '- The preview runs your game as you edit\n' +
      '- Click the preview, then use the arrow keys to move the player, and space to jump\n' +
      '- Walk into a coin to take it: the coin is `Can Be Collected` and the ' +
      'player `Collects`, the Scoreboard adds ten, and the Console counts ' +
      'what it has\n' +
      '- Take all three and you win; the Scoreboard says so\n' +
      '- Avoid the Crawler, which walks its beat and takes a heart off you ' +
      'each time it touches — watch the bar at the top right, and three and ' +
      'it is over\n' +
      '- The coin spins and the player bobs: each is the actor\u2019s own ' +
      'animation, its Main, chosen under Looks like in the Actor Editor\n' +
      '- `console.log` output appears in the Console\n' +
      '- Try changing the player’s start position, gravity, or move speed — or ' +
      'make the ball collectible too, which is one row in `ball.actor`',
    levelData: {expandedSections: true},
  },
  breakout: {
    name: 'Breakout',
    description:
      'A paddle, a bouncing ball, and two rows of bricks to clear. Every ' +
      'mechanic in it is a stock rule.',
    // …with the stock pause menu, imported the way a project imports one.
    // …and the stock Viewport its level is played in.
    source: importStockActor(
      importStockScene(
        buildProject(BREAKOUT_SPEC).source,
        stockSceneById('pauseMenu')!,
      ).source,
      stockActorById('viewport')!,
    ).source,
    instructions:
      '## Breakout\n\nClear the bricks without losing the ball.\n\n' +
      '- Click the preview, then use the left and right arrow keys\n' +
      '- The bricks are `Can Be Collected` and the ball `Collects` them — the ' +
      'Console counts what it has taken\n' +
      '- The room is open at the bottom: `when ⟨Ball⟩ leaves the scene` is how ' +
      'it notices\n' +
      '- The level is `scenes/main.scene`, played inside the Viewport on ' +
      'the Main Screen: select it there to see which scene it holds\n' +
      '- Press P to pause: the stock Pause Menu screen is shown over the ' +
      'game, which stops moving and shows dimmed behind it. Resume goes ' +
      'back; Quit loads the level into the World again. Pick Pause Menu ' +
      'from the screens under My World, above the scene, to move it\n' +
      '- Try a bouncier ball, a wider paddle, or a third row of bricks',
  },
  meteors: {
    name: 'Meteors',
    description:
      'A ship that turns and thrusts, rocks that drift and wrap, and a zapper ' +
      'with a recharge. Arrow Drive, Screen Wrap, Zapping and Expiry.',
    source: withViewport(buildProject(METEORS_SPEC).source),
    instructions:
      '## Meteors\n\nTurn, thrust, and zap the rocks.\n\n' +
      '- Click the preview, then left and right to TURN and up to thrust — ' +
      'there is no friction, so you drift\n' +
      '- Space zaps. `make ⟨this actor⟩ zap` asks; the recharge time answers\n' +
      '- A zap sends whatever the `zaps` handler makes — look in ' +
      '`ship.actor`\n' +
      '- Everything wraps at the edges, which is what makes a small scene a ' +
      'whole world',
  },
  flappy: {
    name: 'Flappy',
    description:
      'A bird that only falls, a key that un-falls it, and a level 48 tiles ' +
      'wide — the first scenario whose scene is bigger than the screen, so the ' +
      'camera has something to do.',
    // …with the stock Viewport the level is played in.
    source: withViewport(buildProject(FLAPPY_SPEC).source),
    instructions:
      '## Flappy\n\nFly through the gaps. The up arrow is the only control.\n\n' +
      '- Click the preview, then press up to flap — the bird is always ' +
      'falling and always moving right\n' +
      '- The level is **48 tiles wide** and the screen is ten, so most of it ' +
      'is off to the right. `Camera Follow` brings it to you and ' +
      '`Camera Confined` stops the view at the ends\n' +
      '- The flap **sets** the speed rather than pushing: a push would add up, ' +
      'and every flap should be the same height\n' +
      '- A coin in each gap is the score. Touching a pipe says so and lets ' +
      'you fly on — there is no restart yet\n' +
      '- Try a wider gap, a heavier bird (`amount of gravity`), or a look ' +
      'offset on the camera so it shows more of what is coming',
  },
  depths: {
    name: 'Depths',
    description:
      'A platformer with a second level behind the first, drawn smaller and ' +
      'slower because its layer is further away, and a door between them.',
    source: withViewport(buildProject(DEPTHS_SPEC).source),
    instructions:
      '## Depths\n\nArrows to walk, space to jump, up at a door to go ' +
      'through it.\n\n' +
      '- The scene has two layers. **Back** is at depth 2: twice as far away ' +
      'as the game, so it is drawn half the size and scrolls half as fast\n' +
      '- The door in the middle is on both layers. Up while touching it runs ' +
      '`move ⟨this actor⟩ to layer ⟨…⟩` in `player.actor`\n' +
      '- The player stands only on the floor of its own layer, and walks ' +
      'through everything on the other\n' +
      '- The coins are up a staircase on Back, which the front has not got\n' +
      '- The camera follows the player whichever layer it is on. Select the ' +
      'Back layer in the scene’s Layers list and try another **Depth**',
  },
  kart: {
    name: 'Kart',
    description:
      'An experiment: a racer seen from behind, its track an ordinary scene ' +
      'tipped back into the distance by an effect on the track’s layer, ' +
      'under a camera that turns with the driver.',
    source: withViewport(buildProject(KART_SPEC).source),
    instructions:
      '## Kart\n\nUp to drive, down to brake, left and right to steer. Hold ' +
      'space in a turn to drift, and let go for a boost. Round the island ' +
      'and back; spikes stop you, and the corner counts your coins.\n\n' +
      '- The Driver **Drives Like a Kart** (`kart.rule`): a top speed, ' +
      'steering that needs speed, and grip that pulls a slide straight\n' +
      '- The circuit is a top-down scene on the **Track** layer, at depth 8, ' +
      'so the view holds eight times as much of it\n' +
      '- `perspective.effect` on that layer reads each row of the screen from ' +
      'further up the track the nearer it is to the horizon. Try its knobs ' +
      'on the Track layer’s page\n' +
      '- The Viewport’s camera follows the driver and **turns with the ' +
      'actor**, so the way the driver faces is up the screen\n' +
      '- Walls are drawn on the track. Coins and spikes are there unseen: each makes a ' +
      'picture of itself on the **Standing** layer, and **Stands on a ' +
      'Floor** puts the picture where the effect draws that spot, upright\n' +
      '- The Standing layer draws **lower in the view in front**, so a near ' +
      'coin covers a far one\n' +
      '- The Driver on the track is unseen too. The **Kart** is its picture, ' +
      'and it has no **each frame** of its own. Its poses, its hop and its ' +
      'shake are animations played from events, and the Driver sets how ' +
      'bright it is each time its **charge changes**\n' +
      '- The **Sky** is a wide picture on a layer behind the track, placed ' +
      'by the scene. **Is a Sky** (`sky.rule`) turns it with the driver, which ' +
      'holds it level on the screen, and slides it as the driver turns\n' +
      '- The count is a **Label** on the Main Screen. The Driver sets its ' +
      'text each time it **collects**',
  },
  jetpack: {
    name: 'Jetpack',
    description:
      'A room 26 by 16 with all of it on screen at once, and a tank that ' +
      'empties while you fly around it — the first level that is a place ' +
      'rather than a corridor, and the first with something that runs out.',
    source: withViewport(buildProject(JETPACK_SPEC).source),
    instructions:
      '## Jetpack\n\nHold space to fly. Arrows to walk. Land on the cans.\n\n' +
      '- Click the preview, then HOLD space — the jetpack is a **force**, so ' +
      'you sink for a moment before you rise, and you keep rising after you ' +
      'let go\n' +
      '- The bar over the ceiling is the tank. Four seconds of holding empties ' +
      'it, and then the same key is only a weak hop\n' +
      '- A big can fills it; a small one is half. Nothing here knows a can is ' +
      'fuel except the Pilot — the can only knows it can be collected\n' +
      '- The press does BOTH `make jump` and `start flying`, with no question ' +
      'round either: `start flying` does nothing on an empty tank, so the hop ' +
      'is what is left\n' +
      '- The whole room is on screen because the Main Screen is 26 by 16 ' +
      'and its Viewport fills it. There is no camera in this project\n' +
      '- **Three gems** are what the level is about. Take all three and the ' +
      'door at the far right opens; walk into it and you are out\n' +
      '- Coins are points and gems are the way out, and they are the SAME ' +
      'rule: both elect `Can Be Collected` and neither knows what it is ' +
      'worth. One handler makes a coin a point\n' +
      '- The door keeps no state. "Unlocked" is "there are no gems left", ' +
      'which the world can be asked at any moment — so the Pilot asks as it ' +
      'takes a gem, to open the door, and asks again when it walks in\n' +
      '- No actor here has an **each frame**. The shuriken spins by its ' +
      'animation, a switched wall fades when it **opens**, and the gauge is ' +
      'set when the Pilot’s **fuel changes**\n' +
      '- The belt carries you if you stand still, the ice will not let you ' +
      'turn round, and the sludge is the slow way across\n' +
      '- Try `thrust`, `top flying speed` and `fuel per second` on the Pilot — ' +
      'those three numbers are the whole feel of it',
  },
  tapper: {
    name: 'Tapper',
    description:
      'Click the coins. The mouse is the only input that can say WHERE as ' +
      'well as when, and this is the smallest game that needs the difference.',
    source: TAPPER_PROJECT.source,
    instructions:
      '## Tapper\n\nClick the coins to take them.\n\n' +
      '- Click the preview first, then click a coin — the coin elects `Can Be ' +
      'Clicked`, and that one row is the whole of what makes it clickable\n' +
      '- The count is the GAME\u2019s: `score` is a property of the Main ' +
      'Screen, so it outlives the coin that raised the event, and the Label ' +
      'is told what to say\n' +
      '- One press is told three times. `when ⟨left⟩ is pressed` is the ' +
      'WORLD\u2019s: it happened to nobody, so the handler has to ask where — ' +
      'watch it print a point for the clicks that hit nothing too\n' +
      '- `is clicked with` is the COIN\u2019s: it landed on that coin, so the ' +
      'handler already knows who, and `this actor` is it\n' +
      '- `presses mouse button` is the scoreboard\u2019s: it elected `Takes ' +
      'Mouse Input`, so it hears every press wherever it landed and prints ' +
      'which button — try the right one\n' +
      '- `mouse position` is not an event at all: it is where the pointer is ' +
      'IN THE WORLD, a different number from where it is on the screen as soon ' +
      'as the camera moves, and it answers whenever you ask\n' +
      '- `crosshair.actor` follows the pointer from a handler of **sees the ' +
      'pointer move**, which the Mouse rule raises from its own each frame: ' +
      'an actor reacts, and a rule is where every frame is',
  },
  novel: {
    name: 'Visual Novel',
    description:
      'A conversation with a portrait and a choice. The only scenario here ' +
      'with no game in it — what happens is what somebody says next.',
    source: NOVEL.source,
    instructions:
      '## A conversation\n\nRead it, and answer her.\n\n' +
      '- Space moves on. At the question, the LEFT and RIGHT arrows answer ' +
      'it — that is `send to line`, and it is the whole of branching\n' +
      "- Open the Main Screen's code and look at `moves to a line`: one branch per " +
      'line, and each line is BLOCKS, so line one brings the portrait on and ' +
      'the last one takes her away\n' +
      '- The box types itself out on a timer of its own — open ' +
      '`speechBox.actor` and read it. `Has a Conversation` is the only ' +
      'ability it is given here, and all it does is keep the place\n' +
      '- Notice what the branches cost: the space bar needs a guard, because ' +
      'the line after the yes-answer is the no-answer',
  },
  sokoban: {
    name: 'Sokoban',
    description:
      'Push the crates onto the marks. The only game here with no speeds in ' +
      'it — a thing is on a square or crossing to the next one, and never ' +
      'anywhere else.',
    source: withViewport(SOKOBAN.source),
    instructions:
      '## Sokoban\n\nPush both crates onto the two marks.\n\n' +
      '- Arrow keys. You move one square at a time, and cannot stop between ' +
      'squares — that is `Moves on a Grid`, and it is what makes this a ' +
      'puzzle rather than a driving game\n' +
      '- A crate moves when you walk into it, IF the square past it is free. ' +
      'Nothing in this project says so: pushing belongs to the rule, because ' +
      'deciding whether a step is legal is the same question as deciding ' +
      'whether a crate can go\n' +
      '- Open `crate.actor` to see the three traits that make a crate, and ' +
      'the one thing this project does write — the win, counted as the ' +
      'crates that are NOT on a mark\n' +
      '- Watch the console for `Solved!`',
  },
  interface: {
    name: 'Interface Kit',
    description:
      'Every interface actor on one screen, answering each other — a Label, ' +
      'a field you can type into, a Button, a bar and a Speech Box.',
    source: interfaceKit(buildProject(EMPTY_APP_SPEC).source),
    // An app, as Notes is: controls on a phone-shaped screen, and nothing
    // a game wants on offer (`appBuilder`).
    levelData: {mode: 'app'},
    instructions:
      '## The interface kit\n\nType your name and press the button.\n\n' +
      '- The Main Screen is a SCENE. The title, the ' +
      'field, the button, the bar and the box are placements on a ' +
      'phone-shaped canvas; the words on the title and the button are ' +
      'property overrides on their placements, in the inspector\n' +
      '- Click the FIELD before you type. Clicking one brings the keyboard ' +
      'to it and takes it from whatever had it, which is how two of them on ' +
      'a screen stay apart — and it is the Tab Navigation rule doing it, ' +
      'not the field. Tab moves between them and Escape lets go\n' +
      '- The bar follows what you type, because the field raises `changed` ' +
      'and the screen\u2019s code answers it. That event is the FIELD\u2019s own, ' +
      'declared in `textInput.actor` — an actor may say something happened ' +
      'without a rule in between\n' +
      '- The box says its line a letter at a time, on a timer it holds. Open ' +
      '`speechBox.actor` and the whole typewriter is six rows\n' +
      '- Every one of these ACTS LIKE the Label: open one and the first row ' +
      'says so. What each adds is one idea — an edge and a click, a panel ' +
      'and a clock, a focus and two handlers',
  },
  app: {
    name: 'Notes',
    description:
      'An app rather than a game: two screens, a form, a list of what you ' +
      'wrote, and it is all still there after a reload.',
    source: notesApp(buildProject(EMPTY_APP_SPEC).source),
    // App Builder: no game rules or actors on offer, and no layers or
    // cameras in the scene editor (`appBuilder`, specs/APPS.md).
    levelData: {mode: 'app'},
    instructions:
      '## Notes\n\nWrite something down. Come back tomorrow and it is ' +
      'still there.\n\n' +
      '- Every piece of this was built on its own and this is where they ' +
      'meet: two SCREENS, a FORM, a LIST, ANCHORING and SAVING ' +
      '(specs/APPS.md)\n' +
      '- NEW NOTE is `show screen`, which puts the write screen on top of ' +
      'home; SAVE and CANCEL are `go back`, which takes it off\n' +
      '- The notes are Note actors, so `remember ⟨…⟩ as ⟨notes⟩` keeps ' +
      'them in one block and not a format. Reload the preview and they ' +
      'come back, because `when ⟨…⟩ is created` does the ' +
      '`bring back what was remembered`\n' +
      '- The Main Screen is home: the header holds the TOP and the button holds ' +
      'the BOTTOM, so the list takes whatever room is left on a window that ' +
      'is not the shape this was drawn at\n' +
      '- The write screen\u2019s buttons raise `save` and `cancel`, which ' +
      'the Main Screen declares and its code answers, so moving a button ' +
      'rewires nothing',
  },
  'many-scenes': {
    name: 'Many Scenes',
    description:
      `Depths with ${MANY_SCENES_COUNT} levels of 200 actors each: for ` +
      'measuring what a large project costs to build and start.',
    source: withViewport(buildProject(MANY_SCENES_SPEC).source),
    instructions:
      '## Many Scenes\n\nDepths, with more levels than any lesson has. ' +
      'Only the first is shown; the rest are there to be built.',
  },
  empty: {
    name: 'Empty',
    description:
      'A screen showing an empty level, and the folders to put things in. ' +
      'What a learner starting from scratch sees.',
    source: withViewport(buildProject(EMPTY_SPEC).source),
    instructions:
      '## An empty game\n\nNothing is in it yet.\n\n' +
      '- Import a rule to give the game an ability, then `use trait` to give ' +
      'an actor a share of it\n' +
      '- Actors are files under `actors/`; add one and place it in ' +
      '`scenes/main.scene`, the level the screen shows\n' +
      '- Upload a picture into `sprites/` to draw with, or `backgrounds/` for a backdrop',
  },
  starter: {
    name: 'Starter',
    description:
      'Collector, a project written for the starter mode: a room, a Hero, ' +
      'gems and a Bat that do nothing until each is given what it can do ' +
      '(specs/STARTER_MODE_PLAN.md).',
    source: COLLECTOR_SOURCE,
    levelData: {interface: 'events'},
    instructions:
      '## Collector\n\nMake a game where the Hero gathers the gems.\n\n' +
      '- Click the **Hero** on the left. Under its picture, press **Add** ' +
      'and pick what it can do\n' +
      '- Make it move, then make it collect things\n' +
      '- Click a **Gem**. Make it something that can be picked up\n' +
      '- Click the **Bat**. Make it chase the Hero\n' +
      '- Click a picture, then click the stage, to put another one down\n' +
      '- Press **Restart** to play your game',
  },
  starterNew: {
    name: 'Starter, new',
    description:
      'An empty project in the starter mode: what a learner making their ' +
      'own game starts from. It opens on the question of what kind of game ' +
      'it is (specs/STARTER_OPENING_PLAN.md).',
    source: withViewport(
      buildProject({
        ...EMPTY_SPEC,
        files: {
          ...EMPTY_SPEC.files,
          level: {
            ...EMPTY_SPEC.files.level,
            contents: JSON.stringify(
              {
                type: 'scene',
                size: {width: 10, height: 10},
                tile: {width: TILE_SIZE, height: TILE_SIZE},
                actors: [],
              },
              null,
              2,
            ),
          },
        },
      }).source,
    ),
    levelData: {interface: 'events'},
    instructions:
      '## Make your game!\n\nYou are free to pick what you would like to ' +
      'make! Try to discover and complete these quests to unlock characters ' +
      'and effects as you go!',
  },
};

/** Whether a string names a scenario — for reading one out of a URL. */
export function isScenarioTag(tag: string | null): tag is WorldScenarioTag {
  return (WORLD_SCENARIO_TAGS as readonly string[]).includes(tag ?? '');
}
