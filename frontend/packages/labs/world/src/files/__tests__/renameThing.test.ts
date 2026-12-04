// Renaming a thing, and what has to move with it.

import {describe, expect, it} from 'vitest';

import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {levelScreen} from '../../__tests__/support/levelScreen';
import type {ActorData} from '../../actors/actorData';
import {actorDocument} from '../../actors/actorDocument';
import {WORLD_SCENARIOS} from '../../fixtures/scenarios';
import {renameThing} from '../renameThing';

const file = (over: Partial<ProjectFile> & {id: string}): ProjectFile => ({
  name: 'x',
  language: 'actor',
  contents: '',
  folderId: 'actors',
  ...over,
});

/** `player.actor`, the Main Screen placing it, and a map that puts one down. */
const project = (): MultiFileSource => ({
  folders: {
    actors: {id: 'actors', name: 'actors', parentId: '0', open: true},
    screens: {id: 'screens', name: 'screens', parentId: '0', open: true},
    maps: {id: 'maps', name: 'maps', parentId: '0', open: true},
  },
  files: {
    a: file({
      id: 'a',
      name: 'player.actor',
      contents: actorDocument({name: 'Player'}),
    }),
    s: file({
      id: 's',
      name: 'main.screen',
      language: 'screen',
      folderId: 'screens',
      contents: levelScreen({
        blocks: {
          blocks: [
            {
              type: 'world_on_screen_loads',
              next: {
                block: {
                  type: 'world_add_actor',
                  fields: {ACTOR: 'actors/player'},
                  next: {
                    block: {
                      // Prose that happens to say the same words.
                      type: 'world_print',
                      inputs: {
                        VALUE: {
                          shadow: {
                            type: 'text',
                            fields: {TEXT: 'actors/player'},
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            {
              // A property the actor declares, whose block type is minted from
              // the actor's PATH.
              type: 'world_get_ActorsPlayer_IdProperty',
              fields: {},
            },
          ],
        },
      }),
    }),
    m: file({
      id: 'm',
      name: 'level1.map',
      language: 'map',
      folderId: 'maps',
      contents: JSON.stringify({
        type: 'map',
        actors: [{type: 'actors/player', id: 'Player'}],
      }),
    }),
  },
  openFiles: [],
});

const read = (source: MultiFileSource, id: string) => source.files[id].contents;

describe('renaming an actor', () => {
  it('renames the thing, and moves its file to match', () => {
    const source = project();

    const {source: next, refusal} = renameThing(source, source.files.a, 'Hero');

    expect(refusal).toBeUndefined();
    expect(next.files.a.name).toBe('hero.actor');
    expect(JSON.parse(read(next, 'a')).name).toBe('Hero');
  });

  it('carries every reference to where the file went', () => {
    const source = project();

    const {source: next} = renameThing(source, source.files.a, 'Hero');
    const screen = JSON.parse(read(next, 's'));

    // The placement, by module path.
    expect(screen.blocks.blocks.blocks[0].next.block.fields.ACTOR).toBe(
      'actors/hero',
    );
    // …and the map, which is a document rather than a workspace.
    expect(JSON.parse(read(next, 'm')).actors[0].type).toBe('actors/hero');
  });

  it('carries it onto a screen, and into code kept in a map', () => {
    // A screen places actors as a map does, and a map's own code and each
    // placement's are workspaces inside the document.
    const source = project();
    source.files.s = file({
      id: 's',
      name: 'main.screen',
      language: 'screen',
      folderId: 'screens',
      contents: JSON.stringify({
        type: 'map',
        actors: [{type: 'actors/player', id: 'Player'}],
      }),
    });
    source.files.m = {
      ...source.files.m,
      contents: JSON.stringify({
        type: 'map',
        actors: [
          {
            type: 'actors/coin',
            id: 'Coin',
            blocks: {
              blocks: {
                blocks: [
                  {
                    type: 'world_get_ActorsPlayer_IdProperty',
                    fields: {KIND: 'actors/player'},
                  },
                ],
              },
            },
          },
        ],
      }),
    };

    const {source: next} = renameThing(source, source.files.a, 'Hero');

    expect(JSON.parse(read(next, 's')).actors[0].type).toBe('actors/hero');
    const coin = JSON.parse(read(next, 'm')).actors[0];
    expect(coin.type).toBe('actors/coin');
    expect(coin.blocks.blocks.blocks[0]).toEqual({
      type: 'world_get_ActorsHero_IdProperty',
      fields: {KIND: 'actors/hero'},
    });
  });

  it('carries the block types minted from its path', () => {
    // An actor's own properties and blocks are keyed by `pathSlug` of the
    // file's path, so a moved file leaves every saved `get id of` block naming
    // a type nothing mints — which is a stand-in block that generates nothing.
    const source = project();

    const {source: next} = renameThing(source, source.files.a, 'Hero');

    expect(JSON.parse(read(next, 's')).blocks.blocks.blocks[1].type).toBe(
      'world_get_ActorsHero_IdProperty',
    );
  });

  it('leaves prose alone', () => {
    // The walk reads FIELDS, and a `log` block's field is a sentence about the
    // project rather than a reference to it.
    const source = project();

    const {source: next} = renameThing(source, source.files.a, 'Hero');
    const said = JSON.parse(read(next, 's')).blocks.blocks.blocks[0].next.block
      .next.block.inputs.VALUE.shadow.fields.TEXT;

    expect(said).toBe('actors/player');
  });

  it('carries a data-shaped actor’s own setters, and keeps it data', () => {
    // specs/ACTOR_EDITOR_PLAN.md, step 3: the data keeps a setter under a key
    // of its own, which the walk reaches through the actor's view.
    const source = project();
    source.files.a = {
      ...source.files.a,
      contents: JSON.stringify({
        type: 'actor',
        name: 'Player',
        properties: [{name: 'lives', type: 'number', access: 'writable'}],
        values: [
          {
            setter: 'world_set_ActorsPlayer_LivesProperty',
            type: 'number',
            value: 3,
          },
        ],
      }),
    };

    const {source: next} = renameThing(source, source.files.a, 'Hero');
    const data = JSON.parse(read(next, 'a'));

    expect(next.files.a.name).toBe('hero.actor');
    expect(data.type).toBe('actor');
    expect(data.name).toBe('Hero');
    expect(data.values[0].setter).toBe('world_set_ActorsHero_LivesProperty');
  });

  it('refuses a name whose file is already taken', () => {
    const source = project();
    source.files.b = file({id: 'b', name: 'hero.actor'});

    const {source: next, refusal} = renameThing(source, source.files.a, 'Hero');

    expect(refusal).toMatch(/already a file called hero.actor/);
    expect(next).toBe(source); // nothing half-done
  });
});

describe('renaming the Depths player', () => {
  it('leaves nothing in the project naming the old path', () => {
    const source = WORLD_SCENARIOS.depths.source;
    const player = Object.values(source.files).find(
      each => each.name === 'player.actor',
    )!;

    const {source: next} = renameThing(source, player, 'Hero');

    const left = Object.values(next.files)
      .filter(each => (each.contents ?? '').includes('"actors/player"'))
      .map(each => each.name);
    expect(left).toEqual([]);
    const screen = Object.values(next.files).find(
      each => each.name === 'main.screen',
    )!;
    expect(screen.contents).toContain('"value": "actors/hero"');
  });
});

describe('renaming a screen', () => {
  it('writes the Main Screen’s own name, and leaves its file where it is', () => {
    const source = project();
    source.files.s = file({
      id: 's',
      name: 'main.screen',
      language: 'screen',
      folderId: 'screens',
      // One never renamed holds no name of its own.
      contents: JSON.stringify({type: 'map', actors: []}),
    });

    const {source: next} = renameThing(source, source.files.s, 'Coins');

    expect(next.files.s.name).toBe('main.screen');
    expect(JSON.parse(read(next, 's')).name).toBe('Coins');
  });
});

describe('renaming a map', () => {
  it('carries the World’s starting map and a placement that names it', () => {
    const source = project();
    source.files.s = file({
      id: 's',
      name: 'main.screen',
      language: 'screen',
      folderId: 'screens',
      contents: JSON.stringify({
        type: 'map',
        worldMap: 'maps/level1',
        actors: [
          {
            type: 'actors/door',
            id: 'Door',
            properties: {Door: {to: 'maps/level1', label: 'maps/level1x'}},
          },
        ],
      }),
    });

    const {source: next, refusal} = renameThing(
      source,
      source.files.m,
      'Level Two',
    );

    expect(refusal).toBeUndefined();
    expect(next.files.m.name).toBe('levelTwo.map');
    const screen = JSON.parse(read(next, 's'));
    expect(screen.worldMap).toBe('maps/levelTwo');
    expect(screen.actors[0].properties.Door).toEqual({
      to: 'maps/levelTwo',
      label: 'maps/level1x',
    });
  });
});

describe('renaming a rule', () => {
  /** A rule, and an actor that takes its trait. */
  const rules = (): MultiFileSource => ({
    folders: {
      rules: {id: 'rules', name: 'rules', parentId: '0', open: true},
      actors: {id: 'actors', name: 'actors', parentId: '0', open: true},
    },
    files: {
      r: file({
        id: 'r',
        name: 'gravity.rule',
        language: 'rule',
        folderId: 'rules',
        contents: JSON.stringify({
          type: 'rule',
          name: 'Gravity',
          ability: 'Has Gravity',
        }),
      }),
      a: file({
        id: 'a',
        name: 'player.actor',
        contents: actorDocument({
          name: 'Player',
          traits: ['Gravity#AffectedByGravityTrait'],
          code: [{type: 'world_get_Gravity_StrengthProperty', fields: {}}],
        }),
      }),
    },
    openFiles: [],
  });

  it('carries the name every trait and member is keyed by', () => {
    // A rule's NAME is a reference in itself: an actor takes
    // `Gravity#AffectedByGravityTrait`, and the block type of every member it
    // declares is minted from the same word.
    const source = rules();

    const {source: next} = renameThing(source, source.files.r, 'Heavy Air');
    const actor = JSON.parse(next.files.a.contents) as ActorData;

    // The trait carries the rule's name AS WRITTEN — `Solid Bodies#SolidTrait`
    // is how every shipped file says one — while the block type carries the
    // slug, which is the same name with the spaces taken out.
    expect(actor.traits).toEqual(['Heavy Air#AffectedByGravityTrait']);
    expect(actor.blocks?.blocks?.blocks?.[0].type).toBe(
      'world_get_HeavyAir_StrengthProperty',
    );
    // …and the rule says its own new name, in the file that moved with it.
    expect(next.files.r.name).toBe('heavyAir.rule');
    expect(JSON.parse(next.files.r.contents).name).toBe('Heavy Air');
  });
});
