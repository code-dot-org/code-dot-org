// What a World Lab level is allowed to say.
//
// Level properties are validated on the way in, and zod objects drop keys they
// were not told about — so a lab's own level data reaches it only if the lab
// registers a schema for its kind (`registerLevelKindSchema`, in App). Without
// this file, `levelData` on a World level is parsed away silently and every
// level looks like the default one.

import {z} from 'zod';

import {LevelPropertiesBaseSchema} from '@code-dot-org/core/api';

/** The lab's own per-level settings. Everything optional: a level says only
 *  what it wants to differ from the editor's defaults. */
export const WorldLevelDataSchema = z.object({
  // Whether a `use rule` / `use trait` block offers to open the file behind it
  // (see `levelData.ts`). Default on — the button is a way into a project the
  // learner owns, and a level turns it off to keep a lesson on one side of the
  // seam.
  showRuleSource: z.boolean().optional(),
  // Toolbox categories to leave out, by the name shown on them ("Gravity",
  // "Loops"). Their blocks stay defined — a workspace that already holds one
  // still renders and still generates code; they are only unreachable from the
  // toolbox.
  hiddenToolboxCategories: z.array(z.string()).optional(),
  // Whether the stock libraries are limited to what the learner has UNLOCKED
  // (progression/shelf). Default OFF, and deliberately: gating is a teaching
  // device, and a lab that quietly started refusing rules to everybody who had
  // never opened the progression would be a worse lab for every teacher and
  // every experienced maker. A level — or, when there is one, an account — says
  // yes to it. See specs/PROGRESSION.md, "Free play".
  gateShelf: z.boolean().optional(),
  // Whether the color picker offers only its named swatches. Default OFF: the
  // picker opens with sixteen colors that have names and the whole color range
  // under them, which is the right answer for anybody making something. A first
  // lesson about color is not a lesson about picking one exactly, and a level
  // says so here (`levelData.simpleColors`).
  simpleColors: z.boolean().optional(),
  // Whether every section of a workspace is always open: the chevron that
  // shows or hides a top block's body is taken off, and a large file opens
  // built rather than collapsed (specs/LAZY_WORKSPACE_PLAN.md). Default OFF.
  expandedSections: z.boolean().optional(),
  // Whether each section's header wears a grip, a column of dots that says
  // it can be picked up and moved (`blockly/sectionGrip`). Default OFF.
  sectionGrips: z.boolean().optional(),
  // Whether a hat's chips (`this`, a kind, a value) wear a grip at their
  // front, which says a press there takes out a block (`fields/thisActorChip`).
  // Default OFF.
  chipGrips: z.boolean().optional(),
  // Whether a hat's chips sit on a stack of copies of themselves, which says
  // there are more to take out (`fields/thisActorChip`). Default ON; `false`
  // turns it off.
  chipStacks: z.boolean().optional(),
  // Where a game opens: on its scene, or on its Main Screen's code
  // (sceneEditor/SceneEditor). Default `scene` — a game is its scene first
  // (specs/SCENE_FIRST.md) — and a lesson whose task is in the workspace says
  // `world`, so a learner lands where the instructions are
  // (specs/CURRICULUM_PLAN.md). A lesson on the scene opens on `main.scene`
  // (specs/LESSONS_AS_SCREENS_PLAN.md).
  worldView: z.enum(['scene', 'world']).optional(),
  // Which TREE of lessons this level belongs to, by catalogue id. Default is
  // the original one, which is every level written before there was more than
  // one. An app progression is a second tree over the same machinery, and it
  // is the thing a level has to name so that the scene, the shelf and the
  // learner's finished tiles all agree which one is meant
  // (progression/catalogues, specs/APPS.md).
  catalogue: z.string().optional(),
  // What is being made: a game, or an app. Default `game`. An app level
  // leaves out what only a game wants — the game rules and actors, the scene's
  // layers and cameras, and their blocks — without refusing a project that
  // already has them (`appBuilder`, specs/APPS.md, "App Builder").
  mode: z.enum(['game', 'app']).optional(),
  // How much of the editor a level shows. Absent is all of it. A tier is a
  // narrower way in to the same project, for a younger learner: `place` is
  // the stage and the preview, `verbs` adds what an actor can do, `events`
  // adds what it does when something happens (`starterMode`,
  // specs/STARTER_MODE_PLAN.md). Not `mode`, which says what is made.
  interface: z.enum(['place', 'verbs', 'events']).optional(),
  // The kind of game a starter level is, which sorts the abilities it
  // offers. A level that says so is never asked
  // (specs/STARTER_OPENING_PLAN.md).
  gameKind: z.enum(['top-down', 'side', 'turn-based']).optional(),
  // Whether a starter level has quests. Absent is yes for one that shows the
  // game's code and does not gate its shelf by lessons; `false` turns them
  // off (specs/QUESTS_PLAN.md).
  quests: z.boolean().optional(),
});

/**
 * World-specific level properties on top of the base ones.
 *
 * Not the Blockly properties: a World level's workspace is a project of files
 * (Codebridge), not one serialized Blockly workspace, so it carries the base
 * properties and this.
 */
export const LevelKindSchema = LevelPropertiesBaseSchema.extend({
  levelData: WorldLevelDataSchema.optional(),
});
