// The world dropdowns list the project's modules: `world_add_actor` (ACTOR) the
// actor templates, `world_start_scene` (SCENE) the scene files, and
// `world_use_animations` (FILE) the animation files. Blockly JSON dropdowns take
// static options, so — like the animation-id dropdown (animationOptions.ts) — an
// extension swaps each field's `menuGenerator_` for one that reads this module's
// registry, which the lab refreshes from the project sources (WorldRuntimeContext
// and BlocklyFileEditor) before the editor loads a block or the generator runs.

import {Blockly, defineExtension, type Extension} from '@code-dot-org/blockly';
import {localization} from '@code-dot-org/core/plugins/localization';

import {IMPORT_ACTOR_VALUE} from '../actors/actorImport';
import {IMPORT_BACKGROUND_VALUE} from '../appearance/appearanceImport';
import type {EffectParameter} from '../effect/model/types';
import {IMPORT_SCREEN_VALUE} from '../scenes/screenImport';
import {IMPORT_SOUND_VALUE} from '../sound/soundImport';

import {actorIconImage} from './actorIcons';
import {actorIcon, actorThumbnail} from './actorThumbnails';
import {editingActorModule} from './editingRule';
import {IMPORT_EFFECT_VALUE} from './effectImport';
import {label} from './label';
import {localizeLabel, localizeText} from './localizeBlocks';
import {projectImage} from './projectImages';

// `[label, path]` dropdown options, refreshed from the project (projectModules).
let projectActors: Array<[string, string]> = [];
let projectSprites: Array<[string, string]> = [];
// The same, for the images under `backgrounds/` — a pool of its own, because a
// sky and a costume are never wanted in the same list (BACKGROUNDS.md §5).
let projectBackgrounds: Array<[string, string]> = [];
// `[label, fileName]` for the project's sounds — the `play sound` / `set music
// to` dropdowns. A pool of their own, like the backdrops': a sound is not
// something to dress an actor in (specs/SOUND.md).
let projectSounds: Array<[string, string]> = [];
// `[label, path]` for the project's `.effect` files — the `add effect` dropdown.
let projectEffectFiles: Array<[string, string]> = [];
// The same for `.style` files, which the world registers by path, and,
// every style NAME they define between them, which is what `use style` offers
// (specs/STYLES_PLAN.md).
let projectStyleFileList: Array<[string, string]> = [];
let projectStyleNameList: string[] = [];
// `[label, path]` for the project's own rule modules under `rules/`, each of
// which the world imports and puts in play (`worldModulePrologue`).
let projectRuleModules: Array<[string, string]> = [];
// Scene path -> the actor module paths it places (for the load-scene generator).
let projectScenes: Record<string, string[]> = {};
/** The World's layers, back to front, as `[name, id]`: what a LAYER dropdown offers. */
let worldLayers: Array<[string, string]> = [];
/**
 * The placements of the scene whose workspace is open — `[id, id]` rows.
 *
 * Set by whoever opens one: the scene editor when it shows a placement's or the
 * scene's own workspace, the headless generator before it loads one
 * (specs/SCENE_SCRIPTS_PLAN.md). A dropdown value the list does not hold is
 * rejected by Blockly on load, so the list is set before the blocks are.
 */
let currentPlacements: string[] = [];
// Effect path -> the parameters that effect declares (for the use-effect
// mutator, which builds one socket row per parameter).
let projectEffectParams: Record<string, EffectParameter[]> = {};

/** Replace the actor options the ACTOR dropdown offers. */
export function setProjectActors(options: Array<[string, string]>): void {
  projectActors = options;
}

// The actors that are interface (a Label, a Scoreboard), and whether a kind
// menu leaves them out, as a starter level's does (specs/STARTER_MODE_PLAN.md).
let interfaceActors = new Set<string>();
let interfaceActorsHidden = false;

export function setInterfaceActors(refs: Iterable<string>): void {
  interfaceActors = new Set(refs);
}

export function setInterfaceActorsHidden(hidden: boolean): void {
  interfaceActorsHidden = hidden;
}

// Who each `.actor` file says it acts like — `actors/healthBar` →
// `actors/progressBar`. Refreshed with the actor options beside it, and read
// by the `acts like` dropdown to work out what would make a cycle.
let actsLikeEdges: Record<string, string> = {};

/** Replace the `acts like` edges the dropdown reads (`projectModules`). */
export function setActorParents(edges: Record<string, string>): void {
  actsLikeEdges = edges;
}

/** The actor `kind` acts like, by module path, if it acts like one. */
export const actorParentOf = (kind: string): string | undefined =>
  actsLikeEdges[kind];

/**
 * Actors this one may act LIKE: the project's `.actor` files, less itself and
 * less anything that already acts like it.
 *
 * BECAUSE A CYCLE IS NOT A LOOP HERE, it is a project that will not load. Each
 * `acts like` compiles to an import of the other actor's module, so `A` acting
 * like `B` acting like `A` is two modules importing each other — resolved to
 * `undefined` at whichever end is evaluated first, and the game dies reading a
 * builder that is not there before anything is on screen. `use rule` leaves
 * the rule being edited out of its own dropdown for the same reason; this has
 * to look further, because the chain can be longer than one.
 *
 * The field is what says which file is asking — a dropdown definition is
 * global and serves every workspace at once (`editingRule`).
 */
export function actorParentOptions(
  field?: Blockly.FieldDropdown,
): DropdownOptions {
  const block = field?.getSourceBlock() ?? undefined;
  const self = editingActorModule(block);
  /** Whether `path` already reaches `self` by acting like it, however far. */
  const reaches = (path: string): boolean => {
    const seen = new Set<string>();
    for (let at: string | undefined = path; at; at = actsLikeEdges[at]) {
      if (at === self) {
        return true;
      }
      if (seen.has(at)) {
        return false; // a cycle that does not pass through us; not ours to fix
      }
      seen.add(at);
    }
    return false;
  };
  const offered = projectActors.filter(
    ([, value]) => value !== self && !reaches(value),
  );
  return orNone(offered, '(no other actors)').map(([label, value]) =>
    pictured(label, value),
  );
}

/** Replace the sprite options — the project's own image files. */
export function setProjectSprites(options: Array<[string, string]>): void {
  projectSprites = options;
}

/** Replace the backdrop options — the project's images under `backgrounds/`. */
export function setProjectBackgrounds(options: Array<[string, string]>): void {
  projectBackgrounds = options;
}

/** Replace the sound options the SOUND dropdowns offer. */
export function setProjectSounds(options: Array<[string, string]>): void {
  projectSounds = options;
}

/** Replace the style-file options the THEME dropdown offers. */
export function setProjectStyleFiles(options: Array<[string, string]>): void {
  projectStyleFileList = options;
}

/** Replace the style names the `use style` dropdown offers. */
export function setProjectStyleNames(names: string[]): void {
  projectStyleNameList = names;
}

/**
 * The project's `.style` files, by path, for the game's preamble: a scene's
 * theme is a string in its document and a placement's a string in a
 * property, so the game is handed every one and looks one up
 * (specs/STYLES_PLAN.md).
 */
export function projectStylePaths(): string[] {
  return projectStyleFileList.map(([, path]) => path);
}

/**
 * Current STYLE dropdown options — a name, which is also its own value.
 *
 * A NAME AND NOT A PATH, which is what makes a theme swappable: a drawing
 * says `button face` and the world says which file that is looked up in.
 */
export function styleNameOptions(): Array<[string, string]> {
  return orNone(
    projectStyleNameList.map(name => [name, name] as [string, string]),
    '(no styles yet)',
  );
}

/**
 * The same list with PLAIN in front of it, for a block a style is optional on.
 *
 * FIRST, and that is the whole of why this exists rather than `styleNameOptions`
 * with a row appended: a dropdown given a value it does not hold falls back to
 * its FIRST option, and a block saved before the field existed has no value at
 * all. So the fallback has to be the behaviour that block already had, which is
 * no style (`world_text_width`).
 */
export function styleNameOrPlainOptions(): Array<[string, string]> {
  return [
    ['(plain)', NONE_VALUE],
    ...projectStyleNameList.map(name => [name, name] as [string, string]),
  ];
}

/** Replace the effect-file options the EFFECT dropdown offers. */
export function setProjectEffectFiles(options: Array<[string, string]>): void {
  projectEffectFiles = options;
}

/** Replace the project's rule modules (paths). */
export function setProjectRuleModules(options: Array<[string, string]>): void {
  projectRuleModules = options;
}

/** The project's own rule modules (`[label, path]`), which every world runs. */
export function ruleModuleOptions(): Array<[string, string]> {
  return projectRuleModules;
}

/** Name the placements of the scene being edited or generated. */
export function setCurrentPlacements(ids: readonly string[]): void {
  currentPlacements = [...ids];
}

/** The placements of the scene being edited or generated, by id. */
export function currentPlacementIds(): readonly string[] {
  return currentPlacements;
}

/** Replace the layer registry. */
export function setWorldLayers(layers: Array<[string, string]>): void {
  worldLayers = layers;
}

/** The World's layers, as `[name, id]`. */
export function worldLayerRows(): Array<[string, string]> {
  return worldLayers;
}

/** Replace the scene registry (id -> the actor kinds each scene places). */
export function setProjectScenes(scenes: Record<string, string[]>): void {
  projectScenes = scenes;
}

/** The scenes with code (`runtime/projectScenes.scriptedScenes`), by id. */
let scripted: ReadonlySet<string> = new Set();

export function setScriptedScenes(ids: readonly string[]): void {
  scripted = new Set(ids);
}

/** Whether the scene has code, so the world imports its module for its script. */
export const sceneHasScript = (id: string): boolean => scripted.has(id);

/** What each scene and screen is called, by id (`projectPlaceNames`). */
let placeNames: Record<string, string> = {};

/** Replace the names of the project's scenes and screens. */
export function setPlaceNames(names: Record<string, string>): void {
  placeNames = names;
}

/** How wide each scene and screen is for its height, by id. */
let placeAspects: Record<string, number> = {};

/** Replace the shapes of the project's scenes and screens. */
export function setPlaceAspects(aspects: Record<string, number>): void {
  placeAspects = aspects;
}

/** How wide the scene or screen with this id is for its height; square if unknown. */
export const placeAspect = (ref: string): number => placeAspects[ref] ?? 1;

/** What the scene or screen with this id is called. */
export function placeName(ref: string): string {
  return placeNames[ref] ?? label(ref.split('/').pop() ?? ref);
}

/** Replace the per-effect parameter registry. */
export function setProjectEffectParameters(
  parameters: Record<string, EffectParameter[]>,
): void {
  projectEffectParams = parameters;
}

/** The parameters an effect declares — read by the use-effect mutator. */
export function effectParameters(path: string): EffectParameter[] {
  return projectEffectParams[path] ?? [];
}

let projectSceneOrder: string[] = [];

/** Replace the order the project's scenes come in, as ids. */
export function setProjectSceneOrder(order: string[]): void {
  projectSceneOrder = order;
}

/**
 * Every scene the project holds, by id, in the project's order: what a world
 * registers, and so the order `start the next scene` goes by.
 */
export function projectScenePaths(): string[] {
  const at = (ref: string) => {
    const found = projectSceneOrder.indexOf(ref);
    return found < 0 ? Infinity : found;
  };
  return Object.keys(projectScenes).sort(
    (a, b) => at(a) - at(b) || a.localeCompare(b),
  );
}

/**
 * The screens the game can show, by module path, with the kinds each places:
 * every `.screen` but the Main Screen, which is the game
 * (specs/SCREEN_STACK_PLAN.md). Apart from the scenes, which the World loads.
 */
let projectScreens: Record<string, string[]> = {};

/** Replace the screen registry. */
export function setProjectScreens(screens: Record<string, string[]>): void {
  projectScreens = screens;
}

/** The actor module paths a screen places. */
export function screenActorTypes(path: string): string[] {
  return projectScreens[path] ?? [];
}

/** Every screen the game can show, by id. */
export function projectScreenPaths(): string[] {
  return Object.keys(projectScreens).sort();
}

/**
 * Every actor module the project holds, by path.
 *
 * For the world's preamble, which registers each so a kind can be found by
 * NAME at runtime. `bring back what was remembered` is handed a path that was
 * stored in a browser — one no import could have followed — so unlike
 * `add actor`, which has the template in hand, it can only look one up
 * (specs/RECORDS_PLAN.md). Scenes are registered for the same reason one level
 * over: a Viewport names one by path in a property.
 */
export function projectActorPaths(): string[] {
  return projectActors.map(([, path]) => path).sort();
}

/** What a dropdown holds before the project offers it anything real. */
export const NONE_VALUE = '';

/**
 * A list, or the one row a dropdown shows when the project offers nothing.
 *
 * Exported because a list assembled elsewhere needs it too: `use rule` builds
 * its options in `domainBlocks` (it labels a rule by the ability the parsed
 * `.rule` declares), and it is precisely the list that may be empty.
 *
 * `empty` NAMES WHAT IS MISSING where the caller knows. "(none)" is a fair
 * answer for a dropdown whose subject a learner may genuinely not want — no
 * trait, no rule, no property of that kind — but it reads as a CHOICE, and for
 * a list of the project's OWN FILES it is not one: a project with no sounds is
 * not a project that chose silence, it is one with nothing in `sounds/` yet.
 * So every dropdown listing the project's own files says so: actors, sprites,
 * backgrounds, animations, sounds, effects, scenes. The line between the two
 * groups is whether an empty list is a state of the PROJECT or an answer the
 * learner might mean, and it is drawn here rather than at each call so that
 * adding a dropdown is a decision about which group it is in.
 *
 * The VALUE is the same either way, so nothing downstream changes: an empty
 * value is "nothing chosen" and the block generates nothing.
 */
export const orNone = (
  options: Array<[string, string]>,
  empty = '(none)',
): Array<[string, string]> =>
  // The words are the lab's, not the project's — there is nothing in the
  // project to name, which is what the line says — so they are read in the
  // reader's language. Here rather than at each call for the same reason the
  // sentence above gives: fifteen call sites, one decision.
  options.length ? options : [[localizeText(empty), NONE_VALUE]];

/** Current ACTOR dropdown options (the project's actor templates). */
export function actorOptions(): Array<[string, string]> {
  return orNone(projectActors, '(no actors yet)');
}

/** Current SPRITE dropdown options (the images the project holds). */
export function spriteOptions(): DropdownOptions {
  return orNone(projectSprites, '(no sprites yet)').map(asPicture);
}

/**
 * One dropdown row for a picture: the picture, with its name as `alt`.
 *
 * A CELL OF A SHEET keeps its name. `switch.png#3` is one frame of a strip, and
 * a field image cannot crop — drawn whole it would show all six squashed into a
 * square, and drawn as the first cell it would be a picture of the wrong frame.
 * The name is the honest answer, and it is the same fallback `pictured` makes
 * for an actor whose thumbnail has not arrived.
 */
function asPicture([label, value]: [string, string]): DropdownOptions[number] {
  const src = value.includes('#') ? undefined : projectImage(value);
  return src
    ? [{src, width: PICTURE_ICON, height: PICTURE_ICON, alt: label}, value]
    : [label, value];
}

/**
 * How big a picture is drawn in a dropdown, square.
 *
 * The actors' size, so the dropdowns a learner meets side by side — `add actor
 * ⟨Coin⟩` and `set sprite ⟨coin⟩` — are the same height.
 */
const PICTURE_ICON = 24;

/** Current BACKGROUND dropdown options (the project's backdrops). */
export function backgroundOptions(): DropdownOptions {
  return orNone(projectBackgrounds, '(no backgrounds yet)').map(asPicture);
}

/**
 * The same, plus an `(import…)` row that opens the stock backdrop shelf.
 *
 * Listed last, and never as the fallback when the project has none — `orNone`
 * still supplies "(no backgrounds yet)" there — so a saved block whose backdrop
 * was deleted does not silently become the import row.
 */
/**
 * Current SOUND dropdown options, plus an `(import…)` row.
 *
 * Both sound blocks offer the row: `play sound` and `set music to` reach the
 * same shelf, and a learner who has no sounds yet is exactly the learner who
 * needs it. Listed last, and never as the fallback when the project has none —
 * `orNone` still supplies "(no sounds yet)" — so a saved block whose file was
 * deleted does not silently become the import row.
 */
export function soundImportOptions(): Array<[string, string]> {
  return [
    ...orNone(projectSounds, '(no sounds yet)'),
    ['(import…)', IMPORT_SOUND_VALUE],
  ];
}

export function backgroundImportOptions(): DropdownOptions {
  return [
    ...orNone(projectBackgrounds, '(no backgrounds yet)').map(asPicture),
    ['(import…)', IMPORT_BACKGROUND_VALUE],
  ];
}

/** Current EFFECT dropdown options (the project's effect files). */
export function effectFileOptions(): Array<[string, string]> {
  return orNone(projectEffectFiles, '(no effects yet)');
}

/**
 * The same, plus an `(import…)` row that opens the stock-effect dialog.
 *
 * Offered by the blocks that APPLY an effect, and not by the two that remove
 * one: importing an effect in order to stop playing it is not a thing anyone
 * means to do.
 *
 * Listed last, and never as the fallback when the project has no effects yet —
 * `orNone` still supplies "(no effects yet)" there — so a saved block whose
 * value is missing does not silently become the import row.
 */
export function effectFileImportOptions(): Array<[string, string]> {
  return [
    ...orNone(projectEffectFiles, '(no effects yet)'),
    ['(import…)', IMPORT_EFFECT_VALUE],
  ];
}

/** Current SCENE dropdown options (the project's scene files). */
export function sceneOptions(): Array<[string, string]> {
  const paths = Object.keys(projectScenes);
  // No `(import…)` row: the shelf holds no scenes now, only screens, which a
  // scene's dropdown cannot hold (specs/SCREEN_STACK_PLAN.md, step 6).
  return orNone(
    paths.map(ref => [placeName(ref), ref]),
    '(no scenes yet)',
  );
}

/**
 * The field each live dropdown rebinds, by extension name.
 *
 * An extension that names a field its block does not have does nothing at all,
 * and quietly: the dropdown keeps the static generator from the block
 * definition, which Blockly calls with no arguments — so any option list that
 * depends on WHERE the block is silently loses that half of itself. A test
 * walks this against the block definitions rather than waiting for someone to
 * open the menu (blockly/__tests__/liveDropdowns.test.ts).
 */
const liveDropdownFields = new Map<string, string>();

/** Which field each live-dropdown extension expects, by extension name. */
export const liveDropdownFieldNames = (): ReadonlyMap<string, string> =>
  liveDropdownFields;

/**
 * Redraw every live dropdown on a workspace.
 *
 * A live dropdown regenerates its options when the menu opens, so what it
 * OFFERS is always current. What it DRAWS is not: the field was painted once
 * and only repaints when something asks. That gap is invisible for a list of
 * names, which does not change under a rendered block — and visible the moment
 * an option becomes a picture, because actor thumbnails are rendered by the
 * sandbox and arrive after the editor has drawn. Without this, a block sits
 * there showing a name until the next unrelated edit repaints it.
 */
export function redrawLiveDropdowns(workspace: Blockly.WorkspaceSvg): void {
  const names = new Set(liveDropdownFields.values());
  for (const block of workspace.getAllBlocks(false)) {
    for (const input of block.inputList) {
      for (const field of input.fieldRow) {
        if (field.name && names.has(field.name)) {
          reselect(field as Blockly.FieldDropdown);
          field.forceRerender();
        }
      }
    }
  }
}

/**
 * Point a dropdown at its option again, from the live list.
 *
 * `forceRerender` alone is not enough, and the reason is easy to miss:
 * `selectedOption` is CACHED, set when the value was last written, and it is
 * what decides whether the field draws text or an image. Redrawing without
 * refreshing it faithfully redraws the stale answer — the name the option was
 * when the block was built, forever, however many pictures have arrived since.
 *
 * The value is untouched; only the option explaining it is looked up again.
 */
function reselect(field: Blockly.FieldDropdown): void {
  const dropdown = field as unknown as {
    selectedOption?: [unknown, string];
    getOptions?: (useCache?: boolean) => Array<[unknown, string]>;
  };
  const chosen = dropdown
    .getOptions?.(false)
    ?.find(([, value]) => value === field.getValue());
  if (chosen) {
    dropdown.selectedOption = chosen;
  }
}

/**
 * Point one dropdown field at a live option list — its menu AND its label.
 *
 * Blockly keeps the two apart, and both need saying:
 *
 *   - the MENU comes from `menuGenerator_`, which a dynamic dropdown calls with
 *     no arguments. Passing the field is how a list can depend on where the
 *     block is — which file it is in, for one.
 *   - the LABEL is `selectedOption`, which `doValueUpdate_` resolves against
 *     `getOptions(true)` — the CACHED list — and, on a miss, leaves exactly as
 *     it was. For a live list that cache is a lie: it is generated when the
 *     block is built, which during a load is before the rest of the file
 *     exists. A `create ⟨actor⟩ in scene` naming a `define actor` further down
 *     the file therefore held the right value and drew the wrong name — the
 *     first actor in the list, because that is what the block was defaulted to
 *     a moment earlier. The value was right, so the game ran with the right
 *     actor and the menu opened on the right row (it regenerates); only the
 *     label anyone reads was wrong.
 *
 * So the cache is refused, and the label is looked up when it is drawn. A value
 * with no option to explain it keeps the name it had, which is the same bargain
 * the validator makes — and the validator belongs here for the same reason, as
 * a dropdown that refuses what its own list has not caught up with is exactly
 * what a live list cannot afford.
 */
export function bindLiveOptions(
  field: Blockly.FieldDropdown,
  options: (field?: Blockly.FieldDropdown) => DropdownOptions,
): void {
  const dropdown = field as unknown as {
    menuGenerator_: () => DropdownOptions;
    getOptions: (useCache?: boolean) => DropdownOptions;
    getText_: () => string | null;
    doClassValidation_?: (value?: string) => string | null;
  };
  const staleLabel = dropdown.getText_.bind(field);
  const validate = dropdown.doClassValidation_?.bind(field);

  dropdown.menuGenerator_ = () => options(field);
  dropdown.getOptions = () => options(field);
  dropdown.getText_ = () => {
    const value = field.getValue();
    const chosen = options(field).find(([, option]) => option === value);
    if (!chosen) {
      return staleLabel();
    }
    // An option may be a picture, and a picture's text is its `alt` — which is
    // what Blockly's own `getText` reports, and what a screen reader reads.
    // `String()` on one of those says "[object Object]".
    const [label] = chosen;
    return typeof label === 'string' ? label : label.alt;
  };

  // A picture cannot say its own name, so the field says it on hover. Only for
  // a picture: a text option already reads as its name, and overriding the
  // tooltip there would replace something the block meant to say.
  field.setTooltip(() => {
    const chosen = options(field).find(
      ([, option]) => option === field.getValue(),
    );
    const label = chosen?.[0];
    if (label && typeof label !== 'string') {
      return label.alt;
    }
    const block = field.getSourceBlock();
    return typeof block?.tooltip === 'string' ? block.tooltip : '';
  });

  // A dropdown normally refuses a value that is not one of its options, and
  // that is wrong for a LIVE one: the options are the project as the editor
  // currently understands it, and a saved workspace can name something the
  // editor has not caught up with. An uploaded spritesheet is the case that
  // bites — its cells are only known once the image has decoded, so a block
  // holding `strip.png#3` was quietly reset to the first picture in the list on
  // every reload, and then saved that way.
  //
  // So an unknown value is kept, and shows as itself until the option that
  // explains it arrives. A value naming something genuinely gone stays visible
  // too, which is the same bargain the renames make: a block that says what it
  // means and is wrong beats one silently changed.
  dropdown.doClassValidation_ = (value?: string) => {
    if (typeof value !== 'string') {
      return validate ? (validate(value) ?? null) : null;
    }
    const known = options(field).some(([, option]) => option === value);
    return known && validate ? (validate(value) ?? value) : value;
  };
}

/**
 * An extension that points `fieldName`'s dropdown at a live options function.
 *
 * `words` says whether the LABELS are the lab's own vocabulary or the names of
 * things in the project, and it decides whether they are translated. Most of
 * these lists are names — actors, traits, rules, files, the enums a learner
 * wrote — and a name is not translated in any language: it is what the learner
 * called the thing. A few are the lab talking about itself, and those read as
 * English to a reader who has none.
 *
 * Off by default because that is the safe way round. A vocabulary list left
 * untranslated reads as English, which is a gap somebody notices; a name list
 * translated by accident renames what a learner made — an actor called `Math`
 * would come back as whatever the Math drawer is called in their language.
 *
 * Extensions, not definitions, is why this exists at all: a live dropdown
 * REPLACES the options `localizeBlocks` translated on the definition, so the
 * seam that handles every other label never sees these.
 */
export function liveDropdown(
  extensionName: string,
  fieldName: string,
  // The field is passed so an option list can depend on where the block is —
  // `use rule` leaves out the rule whose own workspace it is in (editingRule).
  // Most lists are the same everywhere and ignore it.
  options: (field?: Blockly.FieldDropdown) => DropdownOptions,
  {words = false}: {words?: boolean} = {},
): Extension {
  liveDropdownFields.set(extensionName, fieldName);
  const listed = words
    ? (field?: Blockly.FieldDropdown): DropdownOptions =>
        options(field).map(
          ([label, value]) =>
            [
              localizeLabel(label, text => localization.translate(text)),
              value,
            ] as DropdownOptions[number],
        )
    : options;
  return defineExtension(extensionName, {
    extension() {
      const field = this.getField(fieldName) as Blockly.FieldDropdown | null;
      if (!field) {
        return;
      }
      bindLiveOptions(field, listed);

      // A fresh block still holds the static "(none)" fallback; if that isn't
      // one the live registry offers, default to the first real option so the
      // block is usable without opening the menu. Only that fallback: anything
      // else was chosen or loaded, and is not this code's to replace.
      const values = listed(field).map(([, value]) => value);
      const current = field.getValue();
      if (
        values.length > 0 &&
        (current === null || current === '' || current === NONE_VALUE)
      ) {
        field.setValue(values[0]);
      }
    },
  });
}

/** What an ACTOR dropdown offers: the actor templates the project holds. */
export function actorFieldOptions(
  this: unknown,
  field?: unknown,
): DropdownOptions {
  // A block that already names an interface actor keeps it on offer: a
  // value its menu does not hold is one Blockly refuses on load.
  const from = (field ?? this) as {getValue?: () => unknown} | undefined;
  const held =
    typeof from?.getValue === 'function' ? from.getValue() : undefined;
  const offered = interfaceActorsHidden
    ? projectActors.filter(
        ([, value]) => !interfaceActors.has(value) || value === held,
      )
    : projectActors;
  return orNone(offered, '(no actors yet)').map(([label, value]) =>
    pictured(label, value),
  );
}

/** The traits each kind wears, by its ref (`kindTraits`). */
let kindTraits: Readonly<Record<string, readonly string[]>> = {};

export function setKindTraits(
  traits: Readonly<Record<string, readonly string[]>>,
): void {
  kindTraits = traits;
}

/**
 * The kinds `actorFieldOptions` offers that wear `trait`: what an event's
 * dropdown offers for a value that must (specs/EVENT_TRAITS.md). A kind
 * nothing is known of is kept, as is the one the field already names, which
 * Blockly would otherwise refuse on load.
 */
export function actorOptionsWearing(
  trait: string | undefined,
  field?: unknown,
): DropdownOptions {
  const options = actorFieldOptions(field);
  if (!trait) {
    return options;
  }
  const from = field as {getValue?: () => unknown} | undefined;
  const held =
    typeof from?.getValue === 'function' ? from.getValue() : undefined;
  // Blockly refuses a dropdown with nothing in it, and a project may hold no
  // kind that wears it yet.
  const fits = options.filter(
    ([, value]) =>
      value === '' ||
      value === held ||
      !kindTraits[value] ||
      kindTraits[value].includes(trait),
  );
  return fits.length ? fits : [['(none yet)', '']];
}

/** What each kind is called, by its ref and by its module path. */
let kindNames: Readonly<Record<string, string>> = {};

export function setKindNames(names: Readonly<Record<string, string>>): void {
  kindNames = names;
}

/** A kind's name, for a sentence; its path's last part if none is known. */
export const kindName = (kind: string): string =>
  kindNames[kind] ?? kind.split('/').pop() ?? kind;

/** Whether the kind `ref` wears `trait`, as far as the project says. */
export const kindWears = (ref: string, trait: string): boolean =>
  !kindTraits[ref] || kindTraits[ref].includes(trait);

/** Whether a kind wears a trait, or undefined where nothing is known of it. */
export const kindWearsKnown = (
  ref: string,
  trait: string,
): boolean | undefined => kindTraits[ref]?.includes(trait);

/**
 * An actor option as its PICTURE, where we have one.
 *
 * A kind of actor is a thing you can see, and a row of names is a worse way to
 * pick one than a row of pictures — which is what Sprite Lab has always done,
 * and what `CdoFieldImageDropdown` does for animations. Blockly's dropdown
 * takes an option that is either text or an image, never both, so this is a
 * choice rather than an addition.
 *
 * THE NAME IS NOT LOST. It rides along as `alt`, which is what
 * `FieldDropdown.getText` reports for an image option — so a screen reader
 * hears it, and `actorNameFor` reads it back for the tooltip that says which
 * actor a picture is.
 *
 * A thumbnail is rendered by the sandbox and arrives after the editor has
 * drawn, and a world's own inline `define actor` may never get one at all. So
 * the fallback is not an edge case: no picture yet means the name, which is
 * exactly what the dropdown said before this.
 */
function pictured(
  label: string,
  value: string,
  thumbnailKey: string = value,
): DropdownOptions[number] {
  // The elected symbol first. This dropdown is the one surface that can hold
  // neither the picture nor the name — 24 by 24, and an option is an image OR
  // text — so an actor whose appearance is content-dependent is unidentifiable
  // here however well it is drawn (specs/UI_ACTORS.md).
  const src =
    actorIconImage(actorIcon(thumbnailKey) ?? '') ??
    actorThumbnail(thumbnailKey);
  return src
    ? [{src, width: ACTOR_ICON, height: ACTOR_ICON, alt: label}, value]
    : [label, value];
}

/** How big an actor's picture is drawn in a dropdown, square. */
const ACTOR_ICON = 24;

/**
 * What a dropdown may offer: a label, or a picture with the label as its `alt`.
 *
 * Blockly's own `MenuOption` is wider than this (it admits an `HTMLElement` and
 * a third element), and the block definition types are narrower. This is the
 * overlap, which is what both ends actually accept.
 */
export type DropdownOptions = Array<
  [string | {src: string; alt: string; width?: number; height?: number}, string]
>;

export const actorOptionsExtension = liveDropdown(
  'world_actor_options',
  'ACTOR',
  actorFieldOptions,
);

/** The value `actor` stands for: no kind, so every actor. */
export const ANY_KIND = '*';

/** `actor`, then the kinds: a question that need not name one. */
export function anyKindOptions(field?: unknown): DropdownOptions {
  return [
    [localizeText('actor'), ANY_KIND],
    ...actorFieldOptions(field).filter(([, value]) => value !== NONE_VALUE),
  ];
}

export const anyKindOptionsExtension = liveDropdown(
  'world_any_kind_options',
  'ACTOR',
  anyKindOptions,
);

/**
 * The same list plus an `(import…)` row, for the two blocks that PLACE an actor.
 *
 * Not on every actor dropdown. `any ⟨kind⟩` and `is a ⟨kind⟩` ASK about actors,
 * and importing one to ask about it is not a thing anybody wants; more to the
 * point, the row is a sentinel rather than a value, and only a field with the
 * import validator on it can reject one. A dropdown offering the row without
 * that validator would store the sentinel as if it named an actor.
 */
export function actorImportFieldOptions(
  this: unknown,
  field?: unknown,
): DropdownOptions {
  return [
    ...actorFieldOptions.call(this, field),
    ['(import…)', IMPORT_ACTOR_VALUE],
  ];
}

export const actorImportOptionsExtension = liveDropdown(
  'world_actor_import_options',
  'ACTOR',
  actorImportFieldOptions,
);
/**
 * The same list, for a block whose actor dropdown is not called ACTOR.
 *
 * `world_is_a` takes an actor in a SOCKET named ACTOR and names the kind field
 * TYPE, so it needs the extension bound to that name — an extension only
 * rebinds the one field it was given, and the ACTOR one found nothing there.
 * The symptom was narrow: the project's `.actor` files listed (they come from
 * this module's registry, which the static fallback still reads), and a world's
 * OWN `define actor` did not, because those are found through the field.
 */
export const actorTypeOptionsExtension = liveDropdown(
  'world_actor_type_options',
  'TYPE',
  actorFieldOptions,
);
export const effectFileOptionsExtension = liveDropdown(
  'world_effect_file_options',
  'EFFECT',
  effectFileOptions,
);
export const styleNameOptionsExtension = liveDropdown(
  'world_style_name_options',
  'STYLE',
  styleNameOptions,
);
/**
 * …and the same for the block a style is OPTIONAL on.
 *
 * LIVE, like every other project-backed dropdown, and that is not decoration:
 * a block's own `options` are read when the block is DEFINED, which is before
 * any project has been scanned. Without this the list is `(plain)` alone
 * forever, and a stock actor naming `caption` had its value refused and
 * silently replaced — which is exactly what `lessonsPlay`'s dropdown guard was
 * written to catch, and did.
 */
export const styleNameOrPlainOptionsExtension = liveDropdown(
  'world_style_or_plain_options',
  'STYLE',
  styleNameOrPlainOptions,
);
export const effectFileImportOptionsExtension = liveDropdown(
  'world_effect_import_options',
  'EFFECT',
  effectFileImportOptions,
);
/** Make the SOUND dropdowns reflect what the project holds, plus `(import…)`. */
export const soundOptionsExtension = liveDropdown(
  'world_sound_options',
  'SOUND',
  soundImportOptions,
);

export const sceneOptionsExtension = liveDropdown(
  'world_scene_options',
  'SCENE',
  sceneOptions,
);

/**
 * The screens `show screen` can put on top: every one but the Main Screen,
 * and the shelf's, which a pause menu or a confirm arranged already
 * (`scenes/stock`). The row is answered by `screenImportField`.
 */
export function screenOptions(): Array<[string, string]> {
  return [
    ...orNone(
      projectScreenPaths().map(ref => [placeName(ref), ref]),
      '(no screens yet)',
    ),
    ['(import…)', IMPORT_SCREEN_VALUE],
  ];
}

export const screenOptionsExtension = liveDropdown(
  'world_screen_options',
  'SCREEN',
  screenOptions,
);
