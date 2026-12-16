// The stock actor library — actors a learner can import into a project.
//
// The counterpart to the stock RULE library (`rules/stock`), and it exists
// because interface elements are actors: a Label is an actor that elects one
// trait and draws one thing, and so is something a project can simply hold
// (specs/UI_ACTORS.md). There is nothing else to be — a widget would be a
// second scene graph, a second serialization and a second editor, for things
// that differ from actors only in being drawn in screen space, which is what a
// layer already says.
//
// Importing copies the workspace into `actors/<id>.actor`, where it is theirs:
// openable, editable, and no longer connected to anything here.

import type {ActorPurpose} from '../actorPurpose';

import {buttonActor} from './button';
import {COIN_ANIMATION, coinActor} from './coin';
import {CONVEYOR_SPRITE, conveyorActor} from './conveyor';
import {DOOR_SPRITE, doorActor} from './door';
import {dropdownActor} from './dropdown';
import {ENERGY_ORB_SPRITE, energyOrbActor} from './energyOrb';
import {GROUND_SPRITE, groundActor} from './ground';
import {healthBarActor} from './healthBar';
import {ICE_SPRITE, iceActor} from './ice';
import {imageActor} from './image';
import {KEY_SPRITE, keyActor} from './key';
import {labelActor} from './label';
import {LADDER_SPRITE, ladderActor} from './ladder';
import {LEVER_SPRITES, PLATE_SPRITE, leverActor, plateActor} from './lever';
import {listActor} from './list';
import {panelActor} from './panel';
import {PLAYER_ANIMATION, playerActor} from './player';
import {PORTRAIT_SPRITE, portraitActor} from './portrait';
import {progressBarActor} from './progressBar';
import {
  BEETLE_SPRITE,
  beetleActor,
  FORCE_FIELD_SPRITE,
  forceFieldActor,
  GATE_SPRITE,
  gateActor,
  PORTAL_SPRITE,
  portalActor,
  RUNE_PAD_SPRITE,
  runePadActor,
  SILVER_KEY_SPRITE,
  silverKeyActor,
  SLIME_SPRITE,
  slimeActor,
  STAR_SPRITE,
  starActor,
  STONE_PLATE_SPRITE,
  stonePlateActor,
} from './rewards';
import {scrollViewActor} from './scrollView';
import {sliderActor} from './slider';
import {speechBoxActor} from './speechBox';
import {speechBubbleActor} from './speechBubble';
import {TELEPORT_PAD_SPRITE, teleportPadActor} from './teleportPad';
import {textAreaActor} from './textArea';
import {textInputActor} from './textInput';
import {toggleActor} from './toggle';
import {
  CHEST_SPRITE,
  chestActor,
  EMERALD_SPRITE,
  emeraldActor,
  RUBY_SPRITE,
  rubyActor,
} from './treasure';
import {viewportActor} from './viewport';

/** One entry in the library. */
export interface StockActor {
  /** File stem this is imported as — `label` becomes `actors/label.actor`. */
  id: string;
  /** What the actor is, matching its `define actor` NAME — "Label". */
  name: string;
  /** One line on what it is, for the import dialog. */
  description: string;
  /**
   * The stock RULES it elects traits from, by rule name.
   *
   * Read as names rather than derived from the workspace: a `use trait` field
   * stores `Writing#ShowsTextTrait`, and splitting that string to find
   * "Writing" would work until a trait reference changed shape. The names are
   * short and the list is two long; saying them is cheaper than parsing them.
   */
  requires: readonly string[];
  /**
   * The stock ANIMATIONS the actor keeps, by id (`stock/workspace.stockAnimations`).
   *
   * The animation is written into the actor; what is brought with it, for the
   * reason the rules are, are the pictures its keys read — an animation of a
   * picture the project lacks draws nothing, and says so nowhere.
   */
  animations?: readonly string[];
  /**
   * The stock SPRITES the workspace names, by id.
   *
   * For an actor with a still picture. One whose picture is an animation needs
   * nothing here — the animation carries its own strip.
   */
  sprites?: readonly string[];
  /**
   * The stock ACTORS this one acts LIKE, by id.
   *
   * `acts like ⟨actors/progressBar⟩` stores a module path, and a path naming a
   * file the project does not hold is a row that imports nothing: the actor
   * loses the traits, the picture and the per-frame work it was supposed to
   * inherit, silently. So the parent comes with the child — the same bargain
   * `requires` makes for a rule, one level up.
   */
  actors?: readonly string[];
  /**
   * What it is for, which decides the Actor Palette's tab it is under
   * (`actorPurpose`). Written into the file on import.
   */
  for: ActorPurpose;
  /** The `.actor` file, as data, copied on import. */
  contents: string;
}

export const STOCK_ACTORS: readonly StockActor[] = [
  {
    id: 'label',
    for: 'interface',
    name: 'Label',
    description:
      'A word on the screen. Give it text, a size, a color and an anchor, and it draws them — the smallest way for a game to say anything to the player.',
    // NOTHING. The words, their size, their color and their anchor are the
    // Label's own `define property` rows — they were the Writing rule, which
    // had four properties and no behavior at all (specs/UI_ACTORS.md).
    requires: [],
    contents: labelActor,
  },
  {
    id: 'progressBar',
    for: 'interface',
    name: 'Progress Bar',
    description:
      'A bar that fills up. Set its fraction between 0 and 1 and it draws that much of itself — health, a loading bar, how close a boss is to waking. Attach it to an actor to have it ride above one.',
    // NOTHING. The fraction and the two colors are the bar's own `define
    // property` rows — it was a rule with three properties and no behavior,
    // which is a file and a shelf row standing between a learner and three
    // declarations they can read in the actor that uses them.
    requires: [],
    contents: progressBarActor,
  },
  {
    id: 'healthBar',
    for: 'interface',
    name: 'Health Bar',
    description:
      'A Progress Bar for health. Set its “fraction” to an actor’s health over its most health each time that actor is damaged or healed: in that actor’s own code, or in a screen’s code with “any”. Put it in the corner for a HUD, or set its parent to have it ride above the actor it is about.',
    // Everything a bar IS arrives with the bar it acts like: the fraction it
    // fills to and the two colors it fills with are the Progress Bar's own
    // `define property` rows.
    //
    // Where a bar sits is the project's business: one over an enemy's head is
    // the enemy's child (specs/PARENTING.md); one in the corner is nobody's.
    requires: [],
    // …and the bar it IS. `acts like ⟨actors/progressBar⟩` names a module
    // path, and a path naming a file the project lacks inherits nothing at all
    // — no trait, no picture — which is a Health Bar that draws as a plain box
    // and says so nowhere.
    actors: ['progressBar'],
    contents: healthBarActor,
  },
  {
    id: 'button',
    for: 'interface',
    name: 'Button',
    description:
      'A label you can press — with the mouse, or with Enter once the keyboard is on it. It raises “is clicked with” on itself either way, so one handler answers both and needs no hit test of its own.',
    // Mouse for the click, Input for the Enter that stands in for one, and Tab
    // Navigation for the focus that decides WHICH button Enter presses. The
    // words it paints are the Label's own properties, which arrive with the
    // Label it acts like.
    //
    // …AND GESTURES FOR THE PRESSED LOOK, which is the one thing Mouse cannot
    // answer: it raises a targeted click and no targeted press, so "am I the
    // one being held" is a question only Gestures keeps per actor
    // (specs/STYLES_PLAN.md).
    requires: ['Mouse', 'Input', 'Tab Navigation', 'Gestures'],
    // …and the Label it IS, which is where the words, their size and the box
    // they are laid into come from.
    actors: ['label'],
    contents: buttonActor,
  },
  {
    id: 'toggle',
    for: 'interface',
    name: 'Toggle',
    description:
      'A button that is on or off. Click it, or press Enter on it, and it flips — and says “turned on” or “turned off”, so one handler does whatever the switch is for.',
    // Tab Navigation for the focus its ring reads. Mouse, whose click it
    // hears, and Input, whose Enter the Button answers, arrive with the Button
    // it acts like — a hat names a rule's event, and what the file READS is
    // what it has to be sure of (`stockActors.test`).
    requires: ['Tab Navigation'],
    // The Button it acts like, and the Label whose box it reads through it.
    actors: ['button', 'label'],
    contents: toggleActor,
  },
  {
    id: 'slider',
    for: 'interface',
    name: 'Slider',
    description:
      'A bar the player drags. Press it and the knob follows the pointer; the arrow keys nudge it once the keyboard is on it. Read its fraction, or hear “changed” when it moves.',
    // Mouse for the press that jumps it and Gestures for the drag that moves
    // it after, Tab Navigation for the focus its ring reads, and Input for the
    // arrows; its fraction and colours are the Progress Bar's, which it acts
    // like.
    requires: ['Mouse', 'Gestures', 'Tab Navigation', 'Input'],
    actors: ['progressBar'],
    contents: sliderActor,
  },
  {
    id: 'list',
    for: 'interface',
    name: 'List',
    description:
      'A box of words you scroll with a finger and choose one of. The arrows move the highlight, Page Up and Page Down move by a boxful, and Enter chooses — so it works with no pointer at all. Hear “is chosen” for the word and where it was.',
    // Mouse for the press that chooses a row, Gestures for the drag that
    // scrolls, Tab Navigation for the focus its ring reads, and Input for the
    // keys; its colours and size are the Label's, which it acts like.
    requires: ['Mouse', 'Gestures', 'Tab Navigation', 'Input'],
    actors: ['label'],
    contents: listActor,
  },
  {
    id: 'textInput',
    for: 'interface',
    name: 'Text Input',
    description:
      'A line the player types into. Click it or tab to it, and what is typed goes in — with a caret after the last letter, and the words sliding left once they no longer fit.',
    // Input for what was TYPED, which is not a list of keys; Mouse so a click
    // can choose it; and Tab Navigation for the focus itself, which is a fact
    // about the screen rather than about any one field (specs/UI_ACTORS.md).
    requires: ['Input', 'Mouse', 'Tab Navigation'],
    actors: ['label'],
    contents: textInputActor,
  },
  {
    id: 'dropdown',
    for: 'interface',
    name: 'Dropdown',
    description:
      'A list of words with one of them chosen. Click it to open, click a row to choose; the arrows and Enter do the same from the keyboard. The choice is its text, and “chosen” says when it changed.',
    // Mouse for the click and for the press elsewhere that closes it, Tab
    // Navigation for the focus, Input for the keys. Its words and its box are
    // the Label's, which it acts like.
    requires: ['Mouse', 'Tab Navigation', 'Input'],
    actors: ['label'],
    contents: dropdownActor,
  },
  {
    id: 'textArea',
    for: 'interface',
    name: 'Text Area',
    description:
      'Several lines the player types into. Enter starts a new one, the arrows walk the caret up and down them, and the words break where Enter was pressed and nowhere else.',
    // Input for what was typed and the keys that edit it, Mouse so a click
    // can choose it, and Tab Navigation for the focus itself.
    requires: ['Input', 'Mouse', 'Tab Navigation'],
    actors: ['label'],
    contents: textAreaActor,
  },
  {
    id: 'speechBox',
    for: 'interface',
    name: 'Speech Box',
    description:
      'A panel with room for a sentence — what a line of dialogue is read from. It types itself out: say a line and the letters arrive at reading pace.',
    // Time for the clock its letters arrive on, and the Label it IS, which is
    // where the words, the colors and the box come from.
    requires: ['Time'],
    actors: ['label'],
    contents: speechBoxActor,
  },
  {
    id: 'speechBubble',
    for: 'interface',
    name: 'Speech Bubble',
    description:
      'A small bubble of words with a stub pointing down, for over an actor\u2019s head. It has no code: \u201cSays things\u201d in Enhance gives an actor one of its own and shows what the actor says in it.',
    // Speech for staying over its speaker, and the Label it IS.
    requires: ['Speech'],
    actors: ['label'],
    contents: speechBubbleActor,
  },
  {
    id: 'panel',
    for: 'interface',
    name: 'Panel',
    description:
      'A box behind a group. Make a title, a field and a button its children and they move, turn and fade with it — a dialog is a Panel and what it carries.',
    // Nothing: a fill, an edge and the box the Label it acts like already
    // has. Carrying things is the engine's own parenting (specs/PARENTING.md).
    requires: [],
    actors: ['label'],
    contents: panelActor,
  },
  {
    id: 'viewport',
    // Both: the window a Screen shows its game through, and a minimap or a
    // picture-in-picture inside a level; and its own camera is a game's.
    for: 'interface',
    name: 'Viewport',
    description:
      'A window onto a scene of its own. Set its scene and the level shows inside it, with a camera of its own; what is around the window stays put — a level inside its interface.',
    // Shows a Scene is the engine's own, in play everywhere (`rules/viewport`).
    // What it brings are the rules its camera's inspector offers first: to
    // follow, and to stay in the scene (specs/ONE_WORLD_PLAN.md).
    requires: ['Camera Follow', 'Camera Confined'],
    actors: ['label'],
    contents: viewportActor,
  },
  {
    id: 'image',
    for: 'interface',
    name: 'Image',
    description:
      'A picture in a box you decide the size of — a thumbnail in a row, an avatar beside a name. Give it a width, a height and a picture and it fits the picture to them; turn on “stretches” to fill the box exactly instead.',
    // Nothing at all: the box is the Boxed trait's, which every world has,
    // and the picture is drawn by its own drawing.
    requires: [],
    sprites: [PORTRAIT_SPRITE],
    contents: imageActor,
  },
  {
    id: 'scrollView',
    for: 'interface',
    name: 'Scroll View',
    description:
      'A window onto something taller than itself. Put actors in it, then drag it, or tab to it and use the arrows; a bar down the edge says where you are. What a long screen, a settings page or a list of real rows is made of.',
    // Scrolls Its Children is the engine's own; the finger, the click and the keyboard
    // are not. MOUSE IS EASY TO FORGET and fails silently: a hat naming a rule
    // the project lacks is a stand-in, which generates nothing for itself and
    // leaves what was chained under it at the top of the module — where it ran
    // `actor.act(…)` with no actor to run it on.
    requires: ['Gestures', 'Mouse', 'Tab Navigation', 'Input'],
    actors: ['label'],
    contents: scrollViewActor,
  },
  {
    id: 'portrait',
    for: 'interface',
    name: 'Portrait',
    description:
      'The face of whoever is speaking. It starts invisible, so a scene fades it in when its turn comes and out again when it passes.',
    // No rule at all: a picture and two fades, which are its animations.
    requires: [],
    sprites: [PORTRAIT_SPRITE],
    // …and the Image it IS, which draws the picture into its box.
    actors: ['image'],
    contents: portraitActor,
  },
  {
    id: 'coin',
    for: 'game',
    name: 'Coin',
    description:
      'A spinning coin that can be picked up. It knows nothing about points — who may collect it, and what that is worth, are the game\u2019s to say.',
    // Collection alone, which arrives with Collisions of its own accord: "Can
    // Be Collected" requires "Can Collide", and a trait brings its
    // dependencies. NOT Scoring — see the note in `coin.ts`.
    requires: ['Collection'],
    animations: [COIN_ANIMATION],
    contents: coinActor,
  },
  {
    id: 'energy-orb',
    for: 'game',
    name: 'Energy Orb',
    description:
      'A glowing ball that flies, hits, hurts, and disappears a few seconds later. Something for a shooter to send \u2014 repaint it, or give it a picture of your own.',
    // The four things a shot is made of, one rule each: it moves, it can be
    // hit, it hurts what it hits, and it goes away. `Deals Damage` brings
    // `Can Collide` on its own account; naming both is what the file says.
    requires: ['Physics', 'Collisions', 'Expiry', 'Health'],
    sprites: [ENERGY_ORB_SPRITE],
    contents: energyOrbActor,
  },
  {
    id: 'player',
    for: 'game',
    // The GAME it assumes, in the name: this one walks left and right, jumps,
    // and falls, which is the wrong player for a top-down game. See the note
    // in `player.ts`. The id stays `player` — it is the file's stem, and the
    // lessons that place one name it.
    name: 'Platformer Player',
    description:
      'Somebody to be in a side-view game. Walks left and right with the arrow keys, jumps with the jump key (space, unless the game says otherwise), and falls when there is nothing under it \u2014 which is why it comes with a Ground.',
    // Jumping pulls Gravity and Input, and Arrow Keys pulls Physics: two named
    // rules leave five in the project. What the entry names is what the FILE
    // says, and the rule importer works out the rest.
    requires: ['Jumping', 'Arrow Keys'],
    animations: [PLAYER_ANIMATION],
    contents: playerActor,
  },
  {
    id: 'ground',
    for: 'game',
    name: 'Ground',
    description:
      'A tile that holds things up and cannot be walked through. The other half of the Platformer Player \u2014 gravity with nothing to land on is a long fall.',
    requires: ['Gravity', 'Solid'],
    sprites: [GROUND_SPRITE],
    contents: groundActor,
  },
  {
    id: 'ladder',
    for: 'game',
    name: 'Ladder',
    description:
      'A way up that is not a jump. Something that climbs goes up and down it with the arrow keys, and can stand on top of it. Stack several for a tall one.',
    requires: ['Climbing', 'Gravity'],
    sprites: [LADDER_SPRITE],
    contents: ladderActor,
  },
  {
    id: 'ice',
    for: 'game',
    name: 'Ice',
    description:
      'Floor that holds things up and cannot be stopped or turned on: whatever walks on special floors keeps sliding after the key is let go.',
    requires: ['Gravity', 'Solid', 'Surfaces'],
    sprites: [ICE_SPRITE],
    contents: iceActor,
  },
  {
    id: 'conveyor',
    for: 'game',
    name: 'Conveyor Belt',
    description:
      'Floor that carries along whatever walks on special floors while it stands there. Set its belt speed negative and it runs the other way.',
    requires: ['Gravity', 'Solid', 'Surfaces'],
    sprites: [CONVEYOR_SPRITE],
    contents: conveyorActor,
  },
  {
    id: 'ruby',
    for: 'game',
    name: 'Ruby',
    description:
      'A red stone that can be picked up. Worth whatever the game says it is.',
    requires: ['Collection'],
    sprites: [RUBY_SPRITE],
    contents: rubyActor,
  },
  {
    id: 'emerald',
    for: 'game',
    name: 'Emerald',
    description:
      'A green square-cut stone that can be picked up. Worth whatever the game says it is.',
    requires: ['Collection'],
    sprites: [EMERALD_SPRITE],
    contents: emeraldActor,
  },
  {
    id: 'chest',
    for: 'game',
    name: 'Treasure Chest',
    description:
      'A chest that can be picked up, for the prize a room is built around.',
    requires: ['Collection'],
    sprites: [CHEST_SPRITE],
    contents: chestActor,
  },
  {
    id: 'key',
    for: 'game',
    name: 'Key',
    description:
      'Something to pick up and keep for a door. Whatever collects it has it in its bag until it is spent: ask “has a Key?” and say “spends a Key”.',
    requires: ['Collection', 'Inventory'],
    sprites: [KEY_SPRITE],
    contents: keyActor,
  },
  {
    id: 'door',
    for: 'game',
    name: 'Door',
    description:
      'A wall that looks like a door. Nothing walks through it until your code takes it away — when somebody with a Key bumps into it, say.',
    requires: ['Collisions', 'Solid'],
    sprites: [DOOR_SPRITE],
    contents: doorActor,
  },
  {
    id: 'lever',
    for: 'game',
    name: 'Lever',
    description:
      'A switch worked by hand: whatever works levers flips it by pressing E beside it, and the walls on its channel open or close.',
    requires: ['Switches'],
    sprites: [...LEVER_SPRITES],
    contents: leverActor,
  },
  {
    id: 'plate',
    for: 'game',
    name: 'Plate',
    description:
      'A switch on the floor: anything that moves steps on it, and the walls on its channel open or close.',
    requires: ['Switches'],
    sprites: [PLATE_SPRITE],
    contents: plateActor,
  },
  {
    id: 'teleport-pad',
    for: 'game',
    name: 'Teleport Pad',
    description:
      'A way across a room that is not a way through it: whatever uses pads goes from one to another on its channel. Place two and they are a pair.',
    requires: ['Teleport'],
    sprites: [TELEPORT_PAD_SPRITE],
    contents: teleportPadActor,
  },
  {
    id: 'silver-key',
    for: 'game',
    name: 'Silver Key',
    description:
      'A second key, for a second door. Goes in the bag of whatever collects it, as a Key does.',
    requires: ['Collection', 'Inventory'],
    sprites: [SILVER_KEY_SPRITE],
    contents: silverKeyActor,
  },
  {
    id: 'gate',
    for: 'game',
    name: 'Gate',
    description:
      'An iron gate. Nothing walks through it until your code takes it away, as with a Door.',
    requires: ['Collisions', 'Solid'],
    sprites: [GATE_SPRITE],
    contents: gateActor,
  },
  {
    id: 'slime',
    for: 'game',
    name: 'Slime',
    description:
      'Something to stomp on. It does nothing more until you give it more on its card.',
    requires: ['Stomping'],
    sprites: [SLIME_SPRITE],
    contents: slimeActor,
  },
  {
    id: 'beetle',
    for: 'game',
    name: 'Beetle',
    description:
      'Something else to stomp on. It does nothing more until you give it more on its card.',
    requires: ['Stomping'],
    sprites: [BEETLE_SPRITE],
    contents: beetleActor,
  },
  {
    id: 'stone-plate',
    for: 'game',
    name: 'Stone Plate',
    description:
      'A switch on the floor, in stone: anything that moves steps on it, and the walls on its channel open or close.',
    requires: ['Switches'],
    sprites: [STONE_PLATE_SPRITE],
    contents: stonePlateActor,
  },
  {
    id: 'force-field',
    for: 'game',
    name: 'Force Field',
    description:
      'A wall of light that a switch on its channel opens and closes.',
    requires: ['Switches'],
    sprites: [FORCE_FIELD_SPRITE],
    contents: forceFieldActor,
  },
  {
    id: 'portal',
    for: 'game',
    name: 'Portal',
    description:
      'A teleport pad that stands up. Whatever uses pads goes from one to another on its channel.',
    requires: ['Teleport'],
    sprites: [PORTAL_SPRITE],
    contents: portalActor,
  },
  {
    id: 'rune-pad',
    for: 'game',
    name: 'Rune Pad',
    description:
      'A teleport pad cut from stone. Whatever uses pads goes from one to another on its channel.',
    requires: ['Teleport'],
    sprites: [RUNE_PAD_SPRITE],
    contents: runePadActor,
  },
  {
    id: 'star',
    for: 'game',
    name: 'Star',
    description: 'A gold star that can be picked up.',
    requires: ['Collection'],
    sprites: [STAR_SPRITE],
    contents: starActor,
  },
];

/** One by id, for an importer that knows which it wants. */
export const stockActorById = (id: string): StockActor | undefined =>
  STOCK_ACTORS.find(actor => actor.id === id);
