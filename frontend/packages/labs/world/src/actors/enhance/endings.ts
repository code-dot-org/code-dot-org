// The game's two endings, each from one thing the game already says.
//
//   lost  when an actor of a kind runs out of health (Health)
//   won   when the last of a kind is collected (Collection)
//
// WHAT EACH WRITES:
//
//   screens/main.screen    when any ⟨Hero⟩ runs out of health:
//                            lose the game
//                            remove actor ⟨the subject⟩
//
//                          when any ⟨Gem⟩ is collected:
//                            if how many ⟨Gem⟩ in ⟨what is not yet taken⟩ = 0
//                              win the game
//
//   actors/banner.actor    (new) Banner, acting like the Label
//                            trait  Goals#Watches the Ending
//                          when this actor sees the game won:  YOU WIN
//                          when this actor sees the game lost: GAME OVER
//
// ON THE SCREEN, since which kind ends the game is a fact about the game. A
// kind heard from a screen's code is heard wherever its actors are.
//
// COUNTED BY WHAT IS NOT YET TAKEN. A thing collected is in the world until
// the tick ends, and two may be collected in one tick. Counting those left
// in the world would then read two at each, and the game would never be won.
//
// THE GAME GOES ON. Goals says which ending it was and stops nothing.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {authoredName} from '../../blockly/projectModules';
import {folderIn} from '../../projectWrite';
import {newFileId} from '../../runtime/fileIds';
import {fileIdAt, filePath, refAt} from '../../runtime/projectFiles';
import {actorDocument} from '../actorDocument';
import {importStockActor} from '../importStockActor';
import {stockActorById} from '../stock';
import {boxValue} from '../stock/label';
import {labelValue} from '../stock/workspace';

import {actorAt, importRules, me} from './actorPatch';
import type {EnhanceChoice, Enhancement, EnhanceTarget} from './enhancements';
import {addRoot, rootsOf, wears, withVariable} from './patch';
import type {BlockJson} from './patch';
import {codeOf, editScreen, screenAt, type ScreenData} from './screenPatch';

const HAS_HEALTH = 'Health#HasHealthTrait';
const CAN_BE_COLLECTED = 'Collection#CanBeCollectedTrait';
const WATCHES = 'Goals#WatchesTheEndingTrait';

const OUT_HAT = 'world_on_Health_RunsOutOfHealthEvent';
const COLLECTED_HAT = 'world_on_Collection_IsCollectedByEvent';
const LOSE = 'world_do_Goals_LoseTheGameAction';
const WIN = 'world_do_Goals_WinTheGameAction';

const BANNER_PATH = 'actors/banner';
const BANNER_NAME = 'Banner';
const BANNER = {width: 256, height: 64, text: 32};

/** The variable the count walks the world with. */
const EACH = {id: 'endings_each', name: 'each', type: 'Actor'};
const each = () => ({
  block: {type: 'variables_get_Actor', fields: {VAR: EACH}},
});

/** The kinds wearing `trait`, as a question's choices: a path and a name. */
const kindsWearing = (
  source: MultiFileSource,
  trait: string,
): EnhanceChoice[] =>
  Object.keys(source.files)
    .map(id => ({id, path: filePath(source, id) ?? ''}))
    .filter(one => one.path.endsWith('.actor'))
    .map(one => ({
      value: one.path.replace(/\.actor$/, ''),
      name:
        authoredName(source.files[one.id].contents ?? '') ??
        (one.path.split('/').pop() ?? '').replace(/\.actor$/, ''),
    }))
    .filter(choice =>
      wears(
        actorAt(source, {kind: 'actor', path: choice.value, name: ''}),
        trait,
      ),
    );

/** `set text of this actor to ⟨words⟩`. */
const say = (words: string): BlockJson => ({
  type: 'world_set_ActorsLabel_TextProperty',
  inputs: {
    ACTOR: me(),
    VALUE: {block: {type: 'text', fields: {TEXT: words}}},
  },
});

/** Write the Banner's file, if the project has not got one. */
const writeBanner = (source: MultiFileSource): MultiFileSource => {
  if (fileIdAt(source, `${BANNER_PATH}.actor`)) {
    return source;
  }
  const placedIn = folderIn(source, 'actors');
  const fileId = newFileId(placedIn.source);
  const contents = actorDocument({
    name: BANNER_NAME,
    // The screen's, so no level's palette offers it.
    for: 'interface',
    actsLike: 'actors/label',
    traits: [WATCHES],
    values: [
      boxValue('Width', BANNER.width),
      boxValue('Height', BANNER.height),
      labelValue('TextProperty', {type: 'string', value: ''}),
      labelValue('TextSizeProperty', {type: 'number', value: BANNER.text}),
    ],
    code: [
      {
        type: 'world_on_Goals_SeesTheGameWonEvent',
        next: {block: say('YOU WIN')},
      },
      {
        type: 'world_on_Goals_SeesTheGameLostEvent',
        next: {block: say('GAME OVER')},
      },
    ],
  });
  return {
    ...placedIn.source,
    files: {
      ...placedIn.source.files,
      [fileId]: {
        id: fileId,
        name: `${BANNER_NAME.toLowerCase()}.actor`,
        language: 'actor',
        contents,
        folderId: placedIn.folderId,
      },
    },
  };
};

/** Whether the screen has the Banner on it, named by id or by path. */
const hasBanner = (source: MultiFileSource, screen: ScreenData): boolean => {
  const banner = refAt(source, BANNER_PATH);
  return (screen.actors ?? []).some(
    actor => actor.type === banner || actor.type === BANNER_PATH,
  );
};

/** The screen with the Banner over its middle, in no region of the layout. */
const withBanner = (screen: ScreenData): ScreenData => ({
  ...screen,
  actors: [
    ...(screen.actors ?? []),
    {
      type: BANNER_PATH,
      id: BANNER_NAME,
      properties: {
        positional: {
          position: {
            x: ((screen.size?.width ?? 0) * (screen.tile?.width ?? 0)) / 2,
            y: ((screen.size?.height ?? 0) * (screen.tile?.height ?? 0)) / 2,
          },
        },
      },
    },
  ],
});

/** The project with what both endings need: Goals, and a Banner to say it. */
const withEnding = (
  source: MultiFileSource,
  target: EnhanceTarget,
  rules: readonly string[],
): MultiFileSource => {
  let current = importRules(source, ['Goals', ...rules]);
  const label = stockActorById('label');
  if (label) {
    current = importStockActor(current, label).source;
  }
  current = writeBanner(current);
  return editScreen(current, target, screen =>
    hasBanner(current, screen) ? screen : withBanner(screen),
  );
};

/** `when any ⟨kind⟩ runs out of health: lose the game, and it goes`. */
const lostWhenOut = (kind: string): BlockJson => ({
  type: OUT_HAT,
  fields: {SUBJECT: kind},
  next: {
    block: {
      type: LOSE,
      next: {
        block: {
          type: 'world_remove_actor',
          inputs: {ACTOR: {block: {type: 'world_subject_actor'}}},
        },
      },
    },
  },
});

/** `when any ⟨kind⟩ is collected: win the game if none is left to take`. */
const wonWhenCollected = (kind: string): BlockJson => ({
  type: COLLECTED_HAT,
  fields: {SUBJECT: kind},
  next: {
    block: {
      type: 'controls_if',
      inputs: {
        IF0: {
          block: {
            type: 'logic_compare',
            fields: {OP: 'EQ'},
            inputs: {
              A: {
                block: {
                  type: 'world_count_of_kind',
                  fields: {TYPE: kind},
                  inputs: {
                    LIST: {
                      block: {
                        type: 'world_filter_actors',
                        fields: {VAR: EACH},
                        inputs: {
                          // Asked only of what can be taken: no other has it.
                          SOURCE: {
                            block: {
                              type: 'world_actors_with_trait',
                              fields: {TRAIT: CAN_BE_COLLECTED},
                            },
                          },
                          WHERE: {
                            block: {
                              type: 'logic_negate',
                              inputs: {
                                BOOL: {
                                  block: {
                                    type: 'world_get_Collection_TakenProperty',
                                    inputs: {ACTOR: each()},
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
              B: {block: {type: 'math_number', fields: {NUM: 0}}},
            },
          },
        },
        DO0: {block: {type: WIN}},
      },
    },
  },
});

/**
 * Whether the screen ends the game on `hat`, for the kind `answer` names by
 * path or by id, or for any kind when it names none.
 */
const ends = (
  source: MultiFileSource,
  target: EnhanceTarget,
  hat: string,
  answer: string | undefined,
): boolean =>
  rootsOf(codeOf(screenAt(source, target))).some(root => {
    const kind = root.fields?.SUBJECT;
    return (
      root.type === hat &&
      (answer === undefined ||
        kind === answer ||
        kind === refAt(source, answer))
    );
  });

/** One ending: the event that brings it, and what the screen does then. */
const ending = (spec: {
  id: string;
  name: string;
  description: string;
  brings: readonly string[];
  label: string;
  rule: string;
  trait: string;
  hat: string;
  handler: (kind: string) => BlockJson;
}): Enhancement => ({
  id: spec.id,
  subject: 'game',
  name: spec.name,
  description: spec.description,
  brings: spec.brings,
  asks: {
    label: spec.label,
    options: source => kindsWearing(source, spec.trait),
  },
  applied: (source, target, answer) => ends(source, target, spec.hat, answer),
  apply(source, target, answer) {
    if (!answer || ends(source, target, spec.hat, answer)) {
      return source;
    }
    const handler = spec.handler(answer);
    const counts = spec.hat === COLLECTED_HAT;
    return editScreen(
      withEnding(source, target, [spec.rule]),
      target,
      screen => {
        const code = addRoot(codeOf(screen), handler);
        return {
          ...screen,
          blocks: (counts ? withVariable(code, EACH) : code).blocks,
        };
      },
    );
  },
});

export const lostWhenOutEnhancement = ending({
  id: 'lost-when-out',
  name: 'Lost when somebody runs out of health',
  description:
    'Ends the game as a loss when an actor of one kind runs out of health. That actor is removed, and a Banner over the screen says GAME OVER. The game goes on running: what a lost game does next is a handler of "the game is lost".',
  brings: ['Has an Ending', 'a Banner actor'],
  label: 'Who',
  rule: 'Health',
  trait: HAS_HEALTH,
  hat: OUT_HAT,
  handler: lostWhenOut,
});

export const wonWhenCollectedEnhancement = ending({
  id: 'won-when-collected',
  name: 'Won when everything is collected',
  description:
    'Ends the game as a win when the last actor of one kind is collected. A Banner over the screen says YOU WIN. The game goes on running: what a won game does next is a handler of "the game is won".',
  brings: ['Has an Ending', 'a Banner actor'],
  label: 'Every',
  rule: 'Collection',
  trait: CAN_BE_COLLECTED,
  hat: COLLECTED_HAT,
  handler: wonWhenCollected,
});

/** Exported for the test that reads where the Banner was put. */
export const bannerPath = BANNER_PATH;
