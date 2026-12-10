// "Speaks" — words for a while, then quiet, then other words.
//
// The rule holds what is said and when it stops; showing it is the project's.
// So the speaker keeps a text of its own and sets it in answer to the two
// events, which is what the Speech Bubble enhancement does with a bubble.
//
// THE GAP IS PART OF IT: the strip shows the words go without anything
// telling them to, which is the wait this engine otherwise cannot write.

import {ActorBuilder, PositionProperty, Vector} from '../../engine';

import {demoWorld, type RuleDemo, type RuleModules} from './types';

/** Set by `build`, read by `look` and by the script. */
let textOf: unknown;
let say: unknown;
let speakerOf: unknown;
let said = 0;

const LINES = ['HELLO', 'NICE DAY'];
/** Each line is said for most of a beat, and the rest of it is quiet. */
const BEAT = 1.2;
const HELD = 0.8;

export const speechDemo: RuleDemo = {
  rules: ['rules/speech'],
  seconds: 2.4,
  build(modules: RuleModules) {
    const of = (path: string, name: string) => modules[path][name] as never;
    say = of('rules/speech', 'MakeSayForSecondsAction');
    said = 0;
    const world = demoWorld('speech', modules, speechDemo.rules);

    // Its own words, as a Label's are (`demos/conversation`).
    const builder = new ActorBuilder({id: 'speaker', name: 'speaker'});
    textOf = builder.defineProperty('text', 'string', '');
    const speaker = builder
      .useTraits([of('rules/speech', 'SpeaksTrait')])
      .set(PositionProperty, new Vector(96, 64))
      .instantiate('speaker');
    speakerOf = speaker;
    speaker.on(
      of('rules/speech', 'StartsSayingEvent'),
      (_world: unknown, _actor: unknown, words: unknown) => {
        speaker.set(textOf as never, words as never);
      },
    );
    speaker.on(of('rules/speech', 'StopsSayingEvent'), () => {
      speaker.set(textOf as never, '' as never);
    });
    world.addActor(speaker);

    world.act(say as never, speaker as never, LINES[0], HELD);
    // The first cell is drawn before any tick delivers the event, and it is
    // the still an unselected row shows (specs/RULE_DEMOS.md).
    speaker.set(textOf as never, LINES[0] as never);

    return {world, cast: {speaker, text: textOf}};
  },
  input(world, seconds) {
    const due = Math.floor(seconds / BEAT);
    if (due > said && due < LINES.length) {
      said = due;
      world.act(say as never, speakerOf as never, LINES[due], HELD);
    }
  },
  look(_id: string, actor: unknown) {
    return {
      width: 0,
      height: 0,
      color: '#abb2bf',
      text: (actor as {get(p: unknown): string}).get(textOf as never),
      textScale: 2,
    };
  },
};
