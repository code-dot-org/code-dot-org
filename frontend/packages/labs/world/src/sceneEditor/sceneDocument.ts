// A file as the scene editor reads it.
//
// The scene editor edits a SceneDoc; what it reads that from and writes it back
// to is the document's business (`SceneDocumentAdapter`). A `.scene` is the
// document. A `.screen` is a scene document with the game's values beside it as
// keys, and a write must carry those through (specs/SCREEN_SCENE_PLAN.md,
// step 4).

import {MAIN_SCREEN_PATH} from '../mainWorld';

import {parseScene, type SceneDoc} from './sceneModel';
import {
  addScreenProperty,
  removeScreenProperty,
  readScreenHeader,
  writeScreenBackgroundColor,
  writeScreenName,
  writeScreenPropertyDefault,
  writeScreenRuleValue,
  writeScreenTheme,
  writeScreenWorldScene,
} from './screenProperties';
import type {WorldHeader, WorldRuleProperty} from './worldProperties';

export interface SceneDocumentAdapter {
  /** The scene the file holds. */
  read(contents: string): SceneDoc;
  /** The file with `doc` as its scene, and everything else as it was. */
  write(contents: string, doc: SceneDoc): string;
  /** The module the scene's scripts belong to, from the file's path. */
  modulePath(path: string): string;
  /**
   * What the document's own workspace is, when it has one: a scene's, or a
   * screen's, which holds the game's hats rather than the scene hats.
   */
  scriptKind?: 'scene' | 'screen';
  /**
   * The game the document is, for the inspector with nothing selected: its
   * name and properties, and their edits. Only the Main Screen has one.
   */
  world?: {
    read(
      contents: string,
      ruleProperties?: readonly WorldRuleProperty[],
    ): WorldHeader | undefined;
    writeName(contents: string, name: string): string;
    writeDefault(contents: string, property: string, value: string): string;
    /** …and a RULE's setting. */
    writeRuleValue(
      contents: string,
      property: WorldRuleProperty,
      value: string,
    ): string;
    /** …and the color behind the background. */
    writeBackgroundColor(contents: string, color: string): string;
    /** …and the theme it is painted in. */
    writeTheme(contents: string, theme: string | undefined): string;
    /** …and the scene the World starts with. */
    writeWorldScene(contents: string, path: string | undefined): string;
    /** What the inspector's head calls it. */
    title: string;
    /** A new value of the game's own. */
    addProperty?(contents: string, name: string, type: string): string;
    /** …and one taken away. */
    removeProperty?(contents: string, name: string): string;
  };
}

/** A `.scene` file: the document is the scene. */
export const sceneFileDocument: SceneDocumentAdapter = {
  read: parseScene,
  write: (_contents, doc) => JSON.stringify(doc, null, 2),
  modulePath: path => path.replace(/\.scene$/, ''),
};

/** The keys of a screen that are not its scene's, kept through a scene edit. */
const SCREEN_KEYS = [
  'name',
  'properties',
  'events',
  'rules',
  'backgroundColor',
  'worldScene',
  'worldLayers',
] as const;

/**
 * The Main Screen's file: the document is the scene, with the game's values
 * beside it, which its inspector shows.
 */
export const screenFileDocument: SceneDocumentAdapter = {
  read: parseScene,
  write: (contents, doc) => {
    let kept: Record<string, unknown> = {};
    try {
      const held = JSON.parse(contents) as Record<string, unknown>;
      kept = Object.fromEntries(
        SCREEN_KEYS.filter(key => held?.[key] !== undefined).map(key => [
          key,
          held[key],
        ]),
      );
    } catch {
      // A screen that will not parse has nothing to keep.
    }
    return JSON.stringify({...kept, ...doc}, null, 2);
  },
  modulePath: path => path.replace(/\.screen$/, ''),
  scriptKind: 'screen',
  world: {
    title: 'Main Screen',
    read: readScreenHeader,
    writeName: writeScreenName,
    writeDefault: writeScreenPropertyDefault,
    writeRuleValue: writeScreenRuleValue,
    writeBackgroundColor: writeScreenBackgroundColor,
    writeTheme: writeScreenTheme,
    writeWorldScene: writeScreenWorldScene,
    addProperty: addScreenProperty,
    removeProperty: removeScreenProperty,
  },
};

/**
 * The adapter for a `.screen` at `path`. The Main Screen is the game, and
 * shows the game's values; any other screen is laid out as a scene is, and its
 * code is a screen's: `when this screen loads`, not the scene's hats.
 */
export const screenDocumentFor = (path: string): SceneDocumentAdapter =>
  path === `${MAIN_SCREEN_PATH}.screen`
    ? screenFileDocument
    : {
        ...sceneFileDocument,
        modulePath: screenFileDocument.modulePath,
        scriptKind: 'screen',
      };
