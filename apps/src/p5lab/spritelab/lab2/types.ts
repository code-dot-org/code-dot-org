import {WorkspaceSerialization} from '@cdo/apps/blockly/types';
import {BlocklyLevelProperties, ProjectSources} from '@cdo/apps/lab2/types';
import {RGBA} from '@cdo/apps/pixelEditor/tools';

import {AddBlockEntry} from './addBlocks';
import {
  ImageGenerationMetadata,
  ImageSubject,
  ImageType,
} from './ai/images/types';
import {LevelCallout} from './callouts';
import {AnimationPoses} from './characterAnimations';
import {ImageRoleDefaults} from './imageRoleDefaults';
import {LevelMode} from './levelMode';
import {Objective, Objectives} from './objectives';
import {World} from './world';

/** The animation-list category marking an image as a background, not a costume. */
export const BACKGROUNDS_CATEGORY = 'backgrounds';
/** The category marking an image as a square tile for platform pieces. */
export const BLOCKS_CATEGORY = 'blocks';

// The serializable subset of a Sprite Lab animation, mirroring the JSDoc
// `SerializedAnimationProps` typedef in p5lab/shapes.js (which is plain JS, so
// not importable as a TS type).
export interface SerializedAnimationProps {
  name: string;
  sourceUrl?: string;
  frameSize: {x: number; y: number};
  /** The size of the whole stored image: the full strip for a sheet, the
      same as frameSize for a single-frame image. */
  sourceSize?: {x: number; y: number};
  frameCount: number;
  looping: boolean;
  frameDelay: number;
  version?: string;
  categories?: string[];
  /** Physical pixels per art pixel; absent on non-pixel-art animations. */
  pixelGridSize?: number;
  /** Pixel-editor recently-used colors, in first-seen order. */
  recentColors?: RGBA[];
  /** The stored image is already cropped to its content. */
  trimmed?: boolean;
  /** What the image level that made it was for (level_mode.imageRole). */
  role?: string;
  /** Whether a sprite is a character or an object. Stored on its own, not
      only inside `generation`, because a hand edit clears `generation`. */
  subject?: ImageSubject;
  /** True once the student has drawn on the pixels; false while they are
      exactly what the prompt produced. */
  edited?: boolean;
  /** Present on AI-generated images. */
  generation?: ImageGenerationMetadata;
  /** True for an image that began as an AI-generated picture. Kept through
      a hand edit, which clears `generation`. */
  fromGeneration?: boolean;
  /** Present on a character set: where each pose lives in the sheet. */
  poses?: AnimationPoses;
  /** An upload moderation flagged and the student kept anyway. */
  flagged?: boolean;
  /** Set while the image has drawn pixels that the project's next save
      uploads before writing the sources; never present in saved sources. */
  pendingUpload?: boolean;
}

// Mirrors the JSDoc `SerializedAnimationList` typedef in p5lab/shapes.js.
export interface SerializedAnimationList {
  orderedKeys: string[];
  propsByKey: {[key: string]: SerializedAnimationProps};
}

// In-memory animation props (JSDoc `AnimationProps`): serialized props plus
// the loaded image. dataURI is stripped on save.
export interface RuntimeAnimationProps extends SerializedAnimationProps {
  dataURI?: string;
  /** True after the most recent load of the image's file failed. Cleared
      when a new load starts. */
  loadFailed?: boolean;
  /** Why the image's file did not load, once loading it has failed. */
  loadFailure?: {reason: 'httpError' | 'network' | 'notImage'; status?: number};
}

export interface RuntimeAnimationList {
  orderedKeys: string[];
  propsByKey: {[key: string]: RuntimeAnimationProps};
}

/**
 * A named code workspace. The id is the source of truth, being what the
 * go-to-scene block stores; scenes[0] is where Play starts.
 */
export interface Scene {
  id: string;
  name: string;
  /** This scene's Blockly workspace serialization. */
  source?: WorkspaceSerialization;
  /** Starter sprite and block placements, spawned ahead of the program. */
  world?: World;
  /** The scene's first frame as last captured (sceneThumbnails.ts): a
      project asset, and the fingerprint of the scene it shows. */
  thumbnail?: SceneThumbnail;
}

export interface SceneThumbnail {
  url: string;
  fingerprint: string;
}

/** The single ProjectSources.source JSON for a SpriteLab2 project. */
export interface Sources extends ProjectSources {
  /** Costumes and backgrounds, in the classic animationList shape. */
  animations?: SerializedAnimationList;
  /** Per-scene code workspaces. */
  scenes?: Scene[];
  /** Catalog blocks the student added to the toolbox (blockCatalog.ts). */
  chosenBlocks?: string[];
  /** The free play intro has been dismissed. */
  freeplayIntroSeen?: boolean;
  inRestrictedShareMode?: boolean;
  teacherHasConfirmedUploadWarning?: boolean;
}

/** A single-frame image a level gives the project: a lab asset by URL. */
export interface StarterImage {
  name: string;
  imageType: ImageType;
  role?: string;
  src: string;
  /** The image's size in px. */
  frameSize: {x: number; y: number};
  /** Pixel art: the size of one drawn pixel in the file, so previews
      upscale it with hard edges. */
  pixelGridSize?: number;
}

/** A world pattern's further characters, each naming a sprite role. */
export type WorldStartRoles = {[char: string]: string};

export interface SpriteLab2LevelProperties extends BlocklyLevelProperties {
  /** The level's settings as stored (levelConfig/schema.ts). The lab reads
      them through levelConfigOf. */
  levelConfig?: unknown;
  /** Older property: what kind of level this is. */
  levelMode?: LevelMode;
  /** The one scene this level edits, created on first load if the project
      lacks it. The id is the key the go-to-scene block stores; the name is
      what the student sees, applied only at creation. The id 'scene-1' is
      the default scene that getScenes makes from a scene-less project's
      top-level code; a pinned scene with that id uses it instead of adding
      a scene. */
  pinnedScene?: {
    id: string;
    name: string;
    /** The scene's code when the level creates it; the default workspace
        when unset. */
    source?: WorkspaceSerialization;
  };
  /** A second scene the level creates beside the pinned one, for a level
      about jumping between scenes. Its premade world follows the same rules
      as world_start_pattern. */
  extraScene?: {
    id: string;
    name: string;
    source?: WorkspaceSerialization;
    worldStartPattern?: string[];
    worldStartRoles?: WorldStartRoles;
    /** The student can open this scene in the editor beside the pinned
        one; Play still starts the game from the pinned scene. */
    editable?: boolean;
  };
  /** The level's objectives (objectives.ts): the Guide's text, checklist
      and Continue gate. Stored with the steps under `items`. */
  objectives?: Omit<Objectives, 'steps'> & {items?: Objective[]};
  /** Premade world for the pinned scene (worldStartPattern.ts): one string
      per playfield row anchored to the floor. 'B' cells take the block image
      the student made most recently, 'S' the image_role_defaults sprite,
      else their first character. */
  worldStartPattern?: string[];
  /** Further pattern characters, each the newest sprite carrying a role:
      {"F": "friend"}. 'S' and 'B' keep their own meaning. */
  worldStartRoles?: WorldStartRoles;
  /** Image roles the World tab keeps at least one of, in each scene:
      ["treasure", "friend"]. The last square showing an image with one of
      these roles can be erased or painted over only after another has been
      placed. Unset, no role is kept this way. */
  worldKeepsRoles?: string[];
  /** The blocks no earlier level of the lesson required start out of the
      toolbox, and the student adds them from the block catalog
      (blockCatalog.ts). The ones in blocksAlwaysInToolbox are in the toolbox
      from the start. */
  blockCatalog?: boolean;
  blocksAlwaysInToolbox?: string[];
  /** Blocks built on earlier levels cannot be deleted here, in any scene
      the level opens (blockLocks.ts). The blocks under a stack this level adds can,
      and so can the toolbox blocks no earlier level required. */
  lockEarlierBlocks?: boolean;
  /** The free play intro opens the first time the student arrives
      (FreeplayIntroDialog.tsx). */
  freeplayIntro?: boolean;
  /** The role each dropdown starts on (imageRoleDefaults.ts); roles are what
      image levels record through level_mode.imageRole. */
  imageRoleDefaults?: ImageRoleDefaults;
  /** Blocks added to the pinned scene when the student arrives and the
      scene has none of that type (addBlocks.ts), in Blockly's block
      state form: an event to fill in, a placeholder shadow on its `next`.
      An entry with `attachTo` instead hangs its shadow on the end of the
      stack already there whose top block has that type, or with `room`
      keeps that block's height free under it, with no outline. */
  addBlocks?: AddBlockEntry[];
  /** Arrows at the lab's tabs while a condition holds (callouts.ts). */
  callouts?: LevelCallout[];
  /** Images the level gives the project on arrival, when it has no image
      of that name or in that role yet. */
  starterImages?: StarterImage[];
  /** The level runs with no project. The server reads it (or level_config's
      noProject) and sends usesProjects: false, which the lab acts on. */
  noProject?: boolean;
  /** Legacy stringified XML toolbox. */
  toolboxBlocks?: string;
  /** Runtime libraries the level opts into (see usesPlatformPhysics). */
  helperLibraries?: string[];
}
