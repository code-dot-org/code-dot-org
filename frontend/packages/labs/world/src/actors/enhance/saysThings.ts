// "Says things" — the Speech rule, and a bubble to say them in.
//
// The Health enhancement's shape (`enhance/health`), for the same reasons:
// the actor brings its own companion when it is created, keeps it in a
// property of its own, and moves it in its own code.
//
// WHAT IT WRITES, all of it in the ACTOR:
//
//   trait       Speech#Speaks
//   property    ⟨speech bubble⟩ (actor)
//
//   when ⟨this actor⟩ is created:
//     add actor ⟨Speech Bubble⟩ as ⟨bubble⟩ do:
//       set opacity of ⟨bubble⟩ to 0
//       set parent of ⟨bubble⟩ to ⟨this actor⟩
//       set ⟨speech bubble⟩ of ⟨this actor⟩ to ⟨bubble⟩
//
//   when ⟨this actor⟩ starts saying:
//     set text of ⟨speech bubble⟩ to ⟨saying of this actor⟩
//     set width of ⟨speech bubble⟩ to fit the words, up to the widest
//     set height of ⟨speech bubble⟩ to fit the words
//     set opacity of ⟨speech bubble⟩ to 1
//
//   when ⟨this actor⟩ stops saying:
//     set opacity of ⟨speech bubble⟩ to 0
//
// THE BUBBLE IS THE ACTOR'S CHILD, as a Health Bar is, so it is in the
// actor's space and goes when the actor goes. Its own `Shows Speech` trait
// places it over the head and keeps it level (`rules/speech`), so no
// position is written here.
//
// THE SIZE IS A GUESS FROM THE LETTER COUNT. Nothing measures drawn text from
// blocks, so a letter is taken to be `BUBBLE_LETTER` wide: a short line gets
// a bubble that wide, and a long one the widest bubble and as many lines as
// that makes. A sentence of long or wide words may run over.

import type {MultiFileSource} from '@code-dot-org/core/api';

import {pathSlug} from '../../blockly/domainBlocks';
import type {ActorData, ActorProperty} from '../actorData';
import {importStockActor} from '../importStockActor';
import {stockActorById} from '../stock';
import {
  BUBBLE_LETTER,
  BUBBLE_MARGIN,
  BUBBLE_NARROWEST,
  BUBBLE_TAIL,
  BUBBLE_WIDTH,
} from '../stock/speechBubble';

import {actorAt, editActor, importRules, me} from './actorPatch';
import type {Enhancement, EnhanceTarget} from './enhancements';
import {
  addRoot,
  electTraits,
  hasRoot,
  wears,
  withProperties,
  withVariable,
  type BlockJson,
} from './patch';

const BUBBLE_PATH = 'actors/speechBubble';
const SPEAKS = 'Speech#SpeaksTrait';
const CREATED_HAT = 'world_on_Space_CreatedEvent';
const BUBBLE_PROPERTY_EXPORT = 'SpeechBubbleProperty';

const BUBBLE: ActorProperty = {
  name: 'speech bubble',
  type: 'actor',
  access: 'writable',
};

/** Letters a line of the bubble is taken to hold, at its text size. */
const LETTERS_PER_LINE = Math.floor(
  (BUBBLE_WIDTH - BUBBLE_MARGIN * 2) / BUBBLE_LETTER,
);
const LINE_HEIGHT = 13;

const number = (value: number) => ({
  block: {type: 'math_number', fields: {NUM: value}},
});
const sum = (op: string, a: object, b: object) => ({
  block: {type: 'math_arithmetic', fields: {OP: op}, inputs: {A: a, B: b}},
});

const bubbleVariable = (target: EnhanceTarget) => {
  const stem = target.path.split('/').pop() ?? 'actor';
  return {
    id: `enhanceSpeechBubble_${stem}`,
    name: `${stem}Bubble`,
    type: 'Actor',
  };
};

/** `speech bubble of ⟨this actor⟩`. */
const kept = (target: EnhanceTarget) => ({
  block: {
    type: `world_get_${pathSlug(target.path)}_${BUBBLE_PROPERTY_EXPORT}`,
    inputs: {ACTOR: me()},
  },
});

const saying = () => ({
  block: {type: 'world_get_Speech_SayingProperty', inputs: {ACTOR: me()}},
});

/** `lines × LINE_HEIGHT + margins + tail`, lines from the letter count. */
const heightToFit = () =>
  sum(
    'ADD',
    sum(
      'MULTIPLY',
      {
        block: {
          type: 'math_round',
          fields: {OP: 'ROUNDUP'},
          inputs: {
            NUM: sum(
              'DIVIDE',
              {block: {type: 'text_length', inputs: {VALUE: saying()}}},
              number(LETTERS_PER_LINE),
            ),
          },
        },
      },
      number(LINE_HEIGHT),
    ),
    number(BUBBLE_MARGIN * 2 + BUBBLE_TAIL),
  );

/** As wide as the words, between the narrowest bubble and the widest. */
const widthToFit = () => ({
  block: {
    type: 'math_constrain',
    inputs: {
      VALUE: sum(
        'ADD',
        sum(
          'MULTIPLY',
          {block: {type: 'text_length', inputs: {VALUE: saying()}}},
          number(BUBBLE_LETTER),
        ),
        number(BUBBLE_MARGIN * 2),
      ),
      LOW: number(BUBBLE_NARROWEST),
      HIGH: number(BUBBLE_WIDTH),
    },
  },
});

const opacity = (who: object, value: number, next?: BlockJson): BlockJson => ({
  type: 'world_set_Appearance_OpacityProperty',
  inputs: {ACTOR: who, VALUE: number(value)},
  ...(next ? {next: {block: next}} : {}),
});

const created = (target: EnhanceTarget): BlockJson => {
  const variable = bubbleVariable(target);
  const bubble = {
    block: {type: 'variables_get_Actor', fields: {VAR: variable}},
  };
  const remember = {
    type: `world_set_${pathSlug(target.path)}_${BUBBLE_PROPERTY_EXPORT}`,
    inputs: {ACTOR: me(), VALUE: bubble},
  };
  const parented = {
    type: 'world_set_Space_ParentProperty',
    inputs: {ACTOR: bubble, VALUE: me()},
    next: {block: remember},
  };
  return {
    type: CREATED_HAT,
    next: {
      block: {
        type: 'world_add_actor',
        fields: {ACTOR: BUBBLE_PATH, NAMED: 'named', VAR: variable},
        extraState: {named: true},
        inputs: {DO: {block: opacity(bubble, 0, parented)}},
      },
    },
  };
};

const starts = (target: EnhanceTarget): BlockJson => ({
  type: 'world_on_Speech_StartsSayingEvent',
  next: {
    block: {
      type: 'world_set_ActorsLabel_TextProperty',
      inputs: {ACTOR: kept(target), VALUE: saying()},
      next: {
        block: {
          type: 'world_set_Boxed_WidthProperty',
          inputs: {ACTOR: kept(target), VALUE: widthToFit()},
          next: {
            block: {
              type: 'world_set_Boxed_HeightProperty',
              inputs: {ACTOR: kept(target), VALUE: heightToFit()},
              next: {block: opacity(kept(target), 1)},
            },
          },
        },
      },
    },
  },
});

const stops = (target: EnhanceTarget): BlockJson => ({
  type: 'world_on_Speech_StopsSayingEvent',
  next: {block: opacity(kept(target), 0)},
});

const brings = (
  data: ActorData | undefined,
  target: EnhanceTarget,
): boolean => {
  const {id} = bubbleVariable(target);
  return hasRoot(data, block => {
    if (block.type !== 'world_add_actor') {
      return false;
    }
    const variable = block.fields?.VAR as {id?: string} | undefined;
    return variable?.id === id;
  });
};

export const saysThingsEnhancement: Enhancement = {
  id: 'says-things',
  subject: 'actor',
  name: 'Says things in a bubble',
  description:
    'Lets the actor say words for a moment, in a Speech Bubble over its head. Use “make … say … for … seconds” to say something. Every one of these actors gets a bubble of its own.',
  brings: ['Speaks', 'a Speech Bubble it carries with it'],
  refuse(_source: MultiFileSource, target: EnhanceTarget) {
    return target.path === BUBBLE_PATH
      ? 'A Speech Bubble cannot say things in itself.'
      : undefined;
  },
  applied(source: MultiFileSource, target: EnhanceTarget) {
    const actor = actorAt(source, target);
    return wears(actor, SPEAKS) && brings(actor, target);
  },
  apply(source: MultiFileSource, target: EnhanceTarget) {
    const current = importStockActor(
      importRules(source, ['Speech']),
      stockActorById('speechBubble')!,
    ).source;
    return editActor(current, target, data => {
      let next = withProperties(electTraits(data, [SPEAKS]), [BUBBLE]);
      if (!brings(next, target)) {
        next = addRoot(next, created(target));
        next = addRoot(next, starts(target));
        next = addRoot(next, stops(target));
        next = withVariable(next, bubbleVariable(target));
      }
      return next;
    });
  },
};
