// The starter project's shape, and the one rule its ids have to keep.
//
// Codebridge allocates the next id by taking the highest integer id already in
// the project and adding one. A starter shipping an id that is not an integer
// used to poison that sum for the whole session, and two files written in a row
// then landed on the same key — the second silently replacing the first. The
// helpers no longer choke on it, but the starter is where world's ids come from,
// so this is where the contract is kept.

import {describe, expect, it} from 'vitest';

import {getNextFileId, getNextFolderId} from '@code-dot-org/codebridge';

import {DEFAULT_PROJECT, starterFile} from '../constants';
import {dockedIds} from '../engine/core/layout';
import {refAt} from '../runtime/projectFiles';

const source = DEFAULT_PROJECT.source;
const files = Object.values(source.files);
const folders = Object.values(source.folders);

/** A stringified non-negative integer, which is what `buildProject` numbers. */
const isId = (id: string) => /^\d+$/.test(id);

/** What `newFileId` draws for a file the lab writes itself. */
const isDrawnId = (id: string) => /^f[0-9a-f]{12}$/.test(id);

describe('the starter project', () => {
  it('numbers every file it builds, and draws ids for the stock Viewport', () => {
    expect(files.length).toBeGreaterThan(0);
    expect(folders.map(folder => folder.id).filter(id => !isId(id))).toEqual(
      [],
    );
    // The Viewport and its rules are imported after `buildProject`, as a
    // student's import is.
    const drawn = files.filter(file => !isId(file.id));
    expect(drawn.map(file => file.id).filter(id => !isDrawnId(id))).toEqual([]);
    expect(drawn.map(file => file.name).sort()).toEqual([
      'camera.rule',
      'cameraConfined.rule',
      'cameraFollow.rule',
      'viewport.actor',
    ]);
  });

  it('keys each file and folder by its own id', () => {
    for (const [key, file] of Object.entries(source.files)) {
      expect(file.id).toBe(key);
    }
    for (const [key, folder] of Object.entries(source.folders)) {
      expect(folder.id).toBe(key);
    }
  });

  it('leaves the id helpers able to allocate', () => {
    // The bug this file exists for: both of these were the string "NaN".
    expect(isId(getNextFileId(files))).toBe(true);
    expect(isId(getNextFolderId(folders))).toBe(true);
    expect(source.files[getNextFileId(files)]).toBeUndefined();
    expect(source.folders[getNextFolderId(folders)]).toBeUndefined();
  });

  it('puts every file in a folder the project has', () => {
    for (const file of files) {
      expect(source.folders[file.folderId]).toBeDefined();
    }
  });

  it('opens files it holds, and activates one of them', () => {
    for (const id of source.openFiles ?? []) {
      expect(source.files[id]).toBeDefined();
    }
    const active = files.filter(file => file.active);
    expect(active).toHaveLength(1);
    expect(source.openFiles).toContain(active[0].id);
    expect(active[0].name).toBe('main.screen');
  });

  it('says every actor in blocks, so every actor can be opened', () => {
    // The starter is read before it is understood, and a `.js` actor is a file
    // a learner cannot edit with the only editor they have been shown. The
    // project can still hold a JS module — the compiler treats every module
    // alike — but nothing in the starter is one, least of all an ACTOR.
    const actorFolder = folders.find(folder => folder.name === 'actors')!.id;
    const actors = files.filter(file => file.folderId === actorFolder);

    expect(actors.length).toBeGreaterThan(0);
    for (const actor of actors) {
      expect(actor.name).toMatch(/\.actor$/);
      expect(actor.language).toBe('actor');
      // …and each is an actor in the data shape, which the Actor Editor opens
      // (specs/ACTOR_EDITOR_PLAN.md), rather than an empty file that merely
      // has the right extension.
      expect(JSON.parse(actor.contents)).toMatchObject({
        type: 'actor',
        name: expect.any(String),
      });
    }
  });

  it('grounds the tile on both of the rules it needs', () => {
    // Landable and a wall. Either one alone is a bug that reads as physics
    // being broken: no "Acts as Ground" and the player falls through the floor
    // forever, no "Solid" and it is held up by nothing.
    const ground = starterFile('ground').contents;
    expect(ground).toContain('Gravity#ActsAsGroundTrait');
    expect(ground).toContain('Solid Bodies#SolidTrait');
  });

  it('wires collecting across all four of the places it takes', () => {
    // Collecting is the starter's only mechanic that no single file states.
    // Four things have to agree, and three of the four failures are SILENT —
    // the game runs and coins simply do not disappear, with nothing in the
    // console to say why. So they are checked together.
    //
    // The first of the four used to be a `use rule Collects Things` row in the
    // world. It is the FILE now: holding it is what puts it in play
    // (blockly/projectModules), so the rule being here is the whole of the
    // world's half.
    expect(starterFile('collectRule').name).toBe('collect.rule');
    expect(starterFile('coin').contents).toContain(
      'Collection#CanBeCollectedTrait',
    );
    expect(starterFile('player').contents).toContain(
      'Collection#CollectsTrait',
    );
  });

  it('fills its health bar from the Main Screen’s code, by events', () => {
    // A plain Progress Bar with no code: an actor's code hears only that
    // actor (specs/ACTOR_SUBJECT_PLAN.md).
    expect(() => starterFile('healthBar')).toThrow();
    const screen = JSON.parse(starterFile('main').contents) as {
      layout: unknown;
      blocks: {blocks: {blocks: Array<{type: string; fields?: object}>}};
      actors: Array<{id?: string; type?: string; blocks?: unknown}>;
    };
    const bar = screen.actors.find(actor => actor.id === 'HealthBar');
    expect(bar?.type).toBe(refAt(source, 'actors/progressBar'));
    expect(bar?.type).not.toBe('actors/progressBar');
    expect(bar?.blocks).toBeUndefined();
    // Docked in the HUD bar over the Viewport (specs/DOCKING_PLAN.md, step 6).
    expect(dockedIds(screen.layout as never)).toEqual([
      'Scoreboard',
      'HealthBar',
      'Game',
    ]);

    // The game hears any Player made, hurt or healed.
    const hats = screen.blocks.blocks.blocks;
    expect(hats.map(hat => hat.type)).toEqual([
      'world_on_Space_CreatedEvent',
      'world_on_Health_IsDamagedEvent',
      'world_on_Health_IsHealedEvent',
    ]);
    for (const hat of hats) {
      expect(hat.fields).toEqual({SUBJECT: refAt(source, 'actors/player')});
    }
  });

  it('gives the player a jump, in one block instead of four', () => {
    // Three things have to agree, and two of the three failures are silent:
    // the rule has to be in the project at all, the player has to elect the
    // trait, and the space bar has to reach `make ⟨who⟩ jump`. Miss the trait
    // and the action simply does nothing; miss the rule and the block is not
    // in the palette to place.
    expect(starterFile('jumpRule').name).toBe('jump.rule');

    const player = starterFile('player').contents;
    expect(player).toContain('Jumping#JumpsTrait');
    expect(player).toContain('world_do_Jumping_MakeJumpAction');

    // …and the hand-rolled version it replaced is GONE, which is the point of
    // the change rather than a tidy. It was
    //
    //     if ⟨this actor⟩ is on the ground?
    //       apply force ⟨0, -5⟩ on ⟨this actor⟩
    //
    // — a jump that refuses a press one frame late and pushes rather than
    // sets. Leaving it beside the new block would give the space bar two
    // handlers and a doubled jump.
    expect(player).not.toContain('world_do_Physics_ApplyForceAction');
    expect(player).not.toContain('world_query_Gravity_IsOnTheGroundQuery');
  });

  it('gives the count something to count', () => {
    // The player prints how many coins it has taken. With one coin in the scene
    // that number is only ever 1, which makes `how many ⟨Coin⟩ in ⟨collected⟩`
    // look like decoration rather than a question — so the scene ships three.
    const scene = JSON.parse(starterFile('level').contents) as {
      actors: Array<{type: string}>;
    };
    const coin = refAt(source, 'actors/coin');
    expect(coin).not.toBe('actors/coin');
    const coins = scene.actors.filter(actor => actor.type === coin);
    expect(coins.length).toBeGreaterThan(1);

    // And what it counts is the kind, by the id a placed actor carries — the
    // same string the scene places them under.
    expect(starterFile('player').contents).toContain(`"TYPE": "${coin}"`);
  });
});

describe('starterFile', () => {
  it('finds a file by the name it is written under', () => {
    expect(starterFile('main').name).toBe('main.screen');
    expect(starterFile('level').name).toBe('main.scene');
    expect(starterFile('gravityRule').name).toBe('gravity.rule');
    expect(starterFile('sprite-coin').name).toBe('coin.png');
  });

  it('throws on a name the starter does not have', () => {
    // A typo in a test should say so, not read as an empty file.
    expect(() => starterFile('nope')).toThrow(/no starter file/);
  });
});
