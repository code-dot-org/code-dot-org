// Giving an actor something to say — as edits, and then as a game.

import {describe, expect, it} from 'vitest';

import {compileProject} from '../../../__tests__/support/compileProject';
import {PositionProperty, RotationProperty, Vector} from '../../../engine';
import {EMPTY_APP_PROJECT} from '../../../fixtures/scenarios';
import {fileIdAt, projectFiles, refAt} from '../../../runtime/projectFiles';
import type {ActorData} from '../../actorData';
import {importStockActor} from '../../importStockActor';
import {stockActorById} from '../../stock';
import {editActor} from '../actorPatch';
import {enhanceWith} from '../enhancements';
import {addRoot} from '../patch';
import {saysThingsEnhancement} from '../saysThings';

const withPlayer = () =>
  importStockActor(EMPTY_APP_PROJECT, stockActorById('player')!).source;

const PLAYER = {
  kind: 'actor' as const,
  path: 'actors/player',
  name: 'Platformer Player',
};

const enhance = (source: ReturnType<typeof withPlayer>) =>
  enhanceWith(source, PLAYER, {picked: ['says-things'], answers: {}});

const at = (source: ReturnType<typeof withPlayer>, path: string) => {
  const id = fileIdAt(source, path);
  return id ? source.files[id].contents : undefined;
};

describe('the says things enhancement, as edits', () => {
  it('elects Speaks, and brings the rule and the bubble', () => {
    const after = saysThingsEnhancement.apply(withPlayer(), PLAYER);

    const actor = at(after, 'actors/player.actor')!;
    expect(actor).toContain('Speech#SpeaksTrait');
    expect(at(after, 'rules/speech.rule')).toBeTruthy();
    expect(at(after, 'actors/speechBubble.actor')).toBeTruthy();
    expect((JSON.parse(actor) as ActorData).properties).toContainEqual({
      name: 'speech bubble',
      type: 'actor',
      access: 'writable',
    });
  });

  it('does nothing the second time', () => {
    const once = enhance(withPlayer());
    expect(saysThingsEnhancement.applied(once, PLAYER)).toBe(true);
    expect(at(enhance(once), 'actors/player.actor')).toBe(
      at(once, 'actors/player.actor'),
    );
  });

  it('refuses to give a Speech Bubble a bubble', () => {
    expect(
      saysThingsEnhancement.refuse?.(withPlayer(), {
        kind: 'actor',
        path: 'actors/speechBubble',
        name: 'Speech Bubble',
      }),
    ).toBeTruthy();
  });
});

describe('the says things enhancement, played', () => {
  /** `when created: make this actor say ⟨words⟩ for 1 seconds`, in the actor. */
  const greeting = (source: ReturnType<typeof withPlayer>) =>
    editActor(source, PLAYER, data =>
      addRoot(data, {
        type: 'world_on_Space_CreatedEvent',
        next: {
          block: {
            type: 'world_do_Speech_MakeSayForSecondsAction',
            inputs: {
              WHO: {block: {type: 'world_this_actor'}},
              WORDS: {block: {type: 'text', fields: {TEXT: 'Hi'}}},
              SECONDS: {block: {type: 'math_number', fields: {NUM: 1}}},
            },
          },
        },
      }),
    );

  const placed = (greets = false) => {
    const source = greets
      ? greeting(enhance(withPlayer()))
      : enhance(withPlayer());
    const screenId = fileIdAt(source, 'screens/main.screen')!;
    const screen = JSON.parse(source.files[screenId].contents);
    screen.actors.push({
      type: refAt(source, 'actors/player'),
      id: 'player1',
      properties: {positional: {position: {x: 100, y: 100}}},
    });
    return {
      ...source,
      files: {
        ...source.files,
        [screenId]: {
          ...source.files[screenId],
          contents: JSON.stringify(screen),
        },
      },
    };
  };

  it('leaves a bubble that nobody carries where it was put', async () => {
    const source = enhance(withPlayer());
    const screenId = fileIdAt(source, 'screens/main.screen')!;
    const screen = JSON.parse(source.files[screenId].contents);
    screen.actors.push({
      type: refAt(source, 'actors/speechBubble'),
      id: 'alone',
      properties: {positional: {position: {x: 40, y: 50}}},
    });
    const {world} = await compileProject(
      projectFiles({
        ...source,
        files: {
          ...source.files,
          [screenId]: {
            ...source.files[screenId],
            contents: JSON.stringify(screen),
          },
        },
      }),
    );
    world.tick(1 / 60);
    world.tick(1 / 60);
    const [alone] = [...world.actors];
    expect(alone.get(PositionProperty)).toMatchObject({x: 40, y: 50});
  }, 60000);

  it('keeps the bubble in view, under a speaker at the top', async () => {
    const {world, modules} = await compileProject(projectFiles(placed()));
    const speech = modules['rules/speech'] as unknown as {
      SpeaksTrait: never;
      TailSideProperty: never;
      TailAtProperty: never;
    };
    world.tick(1 / 60);
    const actors = [...world.actors];
    const player = actors.find(actor => actor.has(speech.SpeaksTrait))!;
    const bubble = actors.find(actor => !actor.has(speech.SpeaksTrait))!;

    // Hard against the top left corner of the view: no room above or beside.
    player.set(PositionProperty, new Vector(4, 4));
    world.tick(1 / 60);
    const at = bubble.get(PositionProperty);
    expect(at.y).toBeGreaterThan(4);
    expect(bubble.get(speech.TailSideProperty)).toBe(1);
    // Its left edge on the view's, and its tail slid toward the speaker.
    expect(at.x).toBeCloseTo(60, 3);
    expect(bubble.get(speech.TailAtProperty)).toBeLessThan(0);
  }, 60000);

  it('shows what is said as the actor is created', async () => {
    const {world, modules} = await compileProject(projectFiles(placed(true)));
    const speech = modules['rules/speech'] as unknown as {SpeaksTrait: never};
    world.tick(1 / 60);
    world.tick(1 / 60);
    const bubble = [...world.actors].find(
      actor => !actor.has(speech.SpeaksTrait),
    )!;
    const shown = (
      world.renderSnapshot() as Array<{
        actor: unknown;
        opacity?: number;
        drawing?: {width: number; height: number; commands: unknown[]};
      }>
    ).find(one => one.actor === bubble)!;
    expect(shown.opacity).toBe(1);
    expect(shown.drawing?.commands).toContainEqual(
      expect.objectContaining({op: 'text', text: 'Hi'}),
    );
    // Two letters: as narrow as a bubble gets, and one line tall.
    expect([shown.drawing?.width, shown.drawing?.height]).toEqual([36, 33]);
  }, 60000);

  it('shows the words over the actor, then puts them away', async () => {
    const {world, modules} = await compileProject(projectFiles(placed()));
    const speech = modules['rules/speech'] as unknown as {
      SpeaksTrait: never;
      MakeSayForSecondsAction: never;
    };
    world.tick(1 / 60);
    const actors = [...world.actors];
    const player = actors.find(actor => actor.has(speech.SpeaksTrait))!;
    const bubble = actors.find(actor => !actor.has(speech.SpeaksTrait))!;
    const drawn = () => {
      const one = (
        world.renderSnapshot() as Array<{
          actor: unknown;
          opacity?: number;
          drawing?: {width: number; height: number; commands: unknown[]};
        }>
      ).find(one => one.actor === bubble);
      return (
        one && {
          opacity: one.opacity,
          size: [one.drawing?.width, one.drawing?.height],
          commands: one.drawing?.commands,
        }
      );
    };
    // Brought hidden, before anything is said.
    expect(drawn()?.opacity).toBe(0);

    world.act(
      speech.MakeSayForSecondsAction,
      player,
      'Hello there, friend of mine',
      1,
    );
    world.tick(1 / 60);
    world.tick(1 / 60);
    const during = drawn()!;
    expect(during.opacity).toBe(1);
    expect(during.commands).toContainEqual(
      expect.objectContaining({
        op: 'text',
        text: 'Hello there, friend of mine',
      }),
    );
    // Two lines of eighteen letters: the widest bubble, and taller.
    expect(during.size).toEqual([120, 46]);
    // Over the speaker's head with its foot clear of it, and level however
    // the speaker is turned: it is not the speaker's child.
    const speaker = player.get(PositionProperty);
    const over = bubble.get(PositionProperty);
    expect(over.x).toBeCloseTo(speaker.x, 3);
    expect(over.y).toBeLessThan(speaker.y - 22);
    player.set(RotationProperty, 90);
    world.tick(1 / 60);
    expect(bubble.get(RotationProperty)).toBe(0);
    expect(bubble.get(PositionProperty).x).toBeCloseTo(
      player.get(PositionProperty).x,
      3,
    );

    // A second of game time later it has fallen quiet, by itself.
    for (let i = 0; i < 70; i++) {
      world.tick(1 / 60);
    }
    expect(drawn()?.opacity).toBe(0);

    // …and it leaves with its speaker.
    world.removeActor(player);
    world.tick(1 / 60);
    world.tick(1 / 60);
    expect([...world.actors]).not.toContain(bubble);
  }, 60000);
});
