// Resizing a scene, from the editor's own controls.
//
// The model is pinned in sceneModel.test; what this adds is the half a person
// touches — two number fields — and the two things about them that are easy to
// get wrong and invisible when they are: a field being cleared to type into is
// not a size, and shrinking a scene is not a license to delete what is now
// outside it.

import {fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {VIEWPORT_TILES} from '../../runtime/viewport';
import type {SceneDoc} from '../sceneModel';

/**
 * The heavy half: a canvas, replaced by the document it was handed — and
 * the two ways into a workspace, as buttons.
 */
// No lab store: the new blocks' record keys by a channel there is none of.
vi.mock('@code-dot-org/lab/redux', async original => ({
  ...(await original<object>()),
  useAppSelector: () => undefined,
}));

vi.mock('../SceneStage', () => ({
  SceneStage: (props: {
    doc: SceneDoc;
    onDocChange?: (doc: SceneDoc) => void;
    onEditScript?: (id: string | undefined) => void;
    withheld?: ReadonlySet<string>;
    kinds?: Record<string, {name: string}>;
    onEnhanceKind?: (type: string) => void;
    onOpenKind?: (type: string) => void;
    world?: {
      header: {name: string};
      onSetDefault: (property: {name: string}, value: string) => void;
    };
    page?: string;
    facet?: string;
    screenName?: {name: string};
    onSelection?: (label: string | null, kind?: string) => void;
    letGoAsked?: number;
  }) => (
    <div
      data-testid="stage"
      data-facet={props.facet}
      data-size={`${props.doc.size.width}x${props.doc.size.height}`}
      data-actors={props.doc.actors.length}
      data-first-at={JSON.stringify(
        props.doc.actors[0]?.properties?.positional?.position ?? null,
      )}
      data-withheld={[...(props.withheld ?? [])].sort().join(' ')}
      data-page={props.page}
      data-screen-name={props.screenName?.name}
      data-let-go={props.letGoAsked}
      data-kinds={Object.entries(props.kinds ?? {})
        .map(([type, kind]) => `${type}=${kind.name}`)
        .join(' ')}
    >
      <button type="button" onClick={() => props.onEnhanceKind?.('2')}>
        Enhance kind
      </button>
      <button
        type="button"
        onClick={() =>
          props.onSelection?.('placed', Object.keys(props.kinds ?? {})[0])
        }
      >
        Select a placement
      </button>
      <button
        type="button"
        onClick={() =>
          props.onDocChange?.({...props.doc, size: {width: 20, height: 20}})
        }
      >
        Grow the scene
      </button>
      <button type="button" onClick={() => props.onOpenKind?.('2')}>
        Open kind
      </button>
      <button type="button" onClick={() => props.onEditScript?.('a')}>
        Script
      </button>
      <button type="button" onClick={() => props.onEditScript?.(undefined)}>
        Scene script
      </button>
      {props.world && (
        <>
          <span data-testid="world-name">{props.world.header.name}</span>
          <button
            type="button"
            onClick={() => props.world!.onSetDefault({name: 'score'}, '30')}
          >
            Set score
          </button>
        </>
      )}
    </div>
  ),
}));

/**
 * The other heavy half: a Blockly workspace, replaced by its title, a way
 * back, and one edit it can report.
 */
/** What the shelf holds; absent, there is no progression at all. */
let shelf:
  | {
      holds: (unlock: {kind: string; id?: string}) => boolean;
      grantedBy: () => string | undefined;
      openTree?: (tile: string) => void;
    }
  | undefined;
vi.mock('../../progression/progressionContext', () => ({
  useMaybeProgression: () => shelf,
}));

vi.mock('../PlacementScriptEditor', () => ({
  PlacementScriptEditor: (props: {
    title: string;
    kind: string;
    sceneModule: string;
    placements: readonly string[];
    contents: unknown;
    onChange: (next: unknown) => void;
    onBack: () => void;
    frame?: (history: unknown, body: unknown) => JSX.Element;
  }) => (
    <div
      data-testid="script"
      data-kind={props.kind}
      data-module={props.sceneModule}
      data-placements={props.placements.join(',')}
      data-contents={JSON.stringify(props.contents ?? null)}
    >
      <span>{props.title}</span>
      {props.frame?.(<span>code undo</span>, null)}
      <button type="button" onClick={props.onBack}>
        Back
      </button>
      <button
        type="button"
        onClick={() =>
          props.onChange({blocks: {blocks: [{type: 'world_resume_game'}]}})
        }
      >
        Edit
      </button>
    </div>
  ),
}));

const SOURCE: MultiFileSource = {
  files: {
    '1': {
      id: '1',
      name: 'menu.scene',
      language: 'scene',
      folderId: '9',
      contents: '',
    },
    '4': {
      id: '4',
      name: 'main.screen',
      language: 'screen',
      folderId: '6',
      contents: '',
    },
    '5': {
      id: '5',
      name: 'pause.screen',
      language: 'screen',
      folderId: '6',
      contents: '',
    },
    '2': {
      id: '2',
      name: 'coin.actor',
      language: 'actor',
      folderId: '8',
      contents: JSON.stringify({
        blocks: {blocks: [{type: 'world_actor', fields: {NAME: 'Coin'}}]},
      }),
    },
  },
  folders: {
    '9': {id: '9', name: 'scenes', parentId: '0'},
    '8': {id: '8', name: 'actors', parentId: '0'},
    '6': {id: '6', name: 'screens', parentId: '0'},
  },
  openFiles: [],
};

const updateSources = vi.fn();
/** What the level says; no level is a game, the default (`appBuilder`). */
let levelData:
  | {worldView?: 'scene' | 'world'; interface?: 'place' | 'verbs' | 'events'}
  | undefined;
vi.mock('@code-dot-org/lab/contexts', () => ({
  useSources: () => ({
    currentSources: {source: SOURCE},
    updateSources,
    sourcesEpoch: 0,
  }),
  useMaybeLevelProperties: () => (levelData ? {levelData} : undefined),
}));

/** The Actor Creator's seam, answered with whatever a test says was made. */
let created: string | undefined;
const requestActorCreate = vi.fn(async () => created);
vi.mock('../../actors/create/actorCreate', () => ({
  requestActorCreate: () => requestActorCreate(),
}));

/** The lab's Enhance seam, answered by nobody here: what was asked is the test. */
const requestActorEnhance = vi.fn();
vi.mock('../../actors/enhance/actorEnhance', () => ({
  requestActorEnhance: (target: unknown) => requestActorEnhance(target),
}));

vi.mock('../../runtime/WorldRuntimeContext', () => ({
  useWorldRuntime: () => ({getActorInfo: vi.fn(), hasCompiled: false}),
}));

const {SceneEditor} = await import('../SceneEditor');
const {screenDocumentFor, screenFileDocument} = await import(
  '../sceneDocument'
);

/**
 * A scene with two Coins in it, at the size every scene used to be; a placement
 * names its kind by the file's id.
 */
const CONTENTS = JSON.stringify({
  type: 'scene',
  size: {width: VIEWPORT_TILES, height: VIEWPORT_TILES},
  tile: {width: 32, height: 32},
  actors: [
    {type: '2', id: 'a', properties: {}},
    {type: '2', id: 'b', properties: {}},
  ],
});

const open = () => {
  const onChange = vi.fn();
  render(
    <SceneEditor
      fileId="1"
      initialContents={CONTENTS}
      language="scene"
      isReadOnly={false}
      onChange={onChange}
    />,
  );
  return onChange;
};

/** The last document written back, parsed. */
const written = (onChange: ReturnType<typeof vi.fn>): SceneDoc =>
  JSON.parse(onChange.mock.calls.at(-1)![0] as string) as SceneDoc;

describe('SceneEditor size controls', () => {
  it('shows another screen at the Main Screen’s size, with no size of its own', () => {
    // Arranged at 8 by 8, with a panel held in the middle: the game shows
    // every screen at the Main Screen's size (`World.loadScreen`), so that is
    // where it is drawn, and where its anchors put things.
    render(
      <SceneEditor
        fileId="5"
        initialContents={JSON.stringify({
          type: 'scene',
          size: {width: 8, height: 8},
          tile: {width: 32, height: 32},
          actors: [
            {
              type: 'actors/panel',
              id: 'Pause',
              anchor: 'center',
              properties: {positional: {position: {x: 128, y: 128}}},
            },
          ],
        })}
        language="screen"
        document={screenDocumentFor('screens/pause.screen')}
        isReadOnly={false}
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText('Width')).toBeNull();
    const stage = screen.getByTestId('stage');
    expect(stage).toHaveAttribute(
      'data-size',
      `${VIEWPORT_TILES}x${VIEWPORT_TILES}`,
    );
    expect(stage).toHaveAttribute(
      'data-first-at',
      JSON.stringify({x: VIEWPORT_TILES * 16, y: VIEWPORT_TILES * 16}),
    );
  });

  it('opens at the size the scene states', () => {
    open();

    expect(screen.getByLabelText('Width')).toHaveValue(VIEWPORT_TILES);
    expect(screen.getByLabelText('Height')).toHaveValue(VIEWPORT_TILES);
    expect(screen.getByTestId('stage')).toHaveAttribute(
      'data-size',
      `${VIEWPORT_TILES}x${VIEWPORT_TILES}`,
    );
  });

  it('resizes each axis on its own', () => {
    const onChange = open();

    fireEvent.change(screen.getByLabelText('Width'), {target: {value: '20'}});
    expect(written(onChange).size).toEqual({
      width: 20,
      height: VIEWPORT_TILES,
    });

    fireEvent.change(screen.getByLabelText('Height'), {target: {value: '4'}});
    expect(written(onChange).size).toEqual({width: 20, height: 4});
    expect(screen.getByTestId('stage')).toHaveAttribute('data-size', '20x4');
  });

  it('undoes the typing as one step, and redoes it', () => {
    // specs/SHELL_PLAN.md, step 5.
    const onChange = open();
    const undo = screen.getByRole('button', {name: 'Undo'});
    const redo = screen.getByRole('button', {name: 'Redo'});
    expect(undo).toBeDisabled();

    // Typing 1 then 2: two writes, one gesture.
    fireEvent.change(screen.getByLabelText('Width'), {target: {value: '1'}});
    fireEvent.change(screen.getByLabelText('Width'), {target: {value: '12'}});
    fireEvent.change(screen.getByLabelText('Height'), {target: {value: '4'}});
    expect(screen.getByTestId('stage')).toHaveAttribute('data-size', '12x4');

    fireEvent.click(undo);
    expect(screen.getByTestId('stage')).toHaveAttribute('data-size', '12x10');
    expect(screen.getByTestId('history-announcer')).toHaveTextContent(
      'Undid: changed the size',
    );
    fireEvent.click(undo);
    expect(written(onChange).size).toEqual({
      width: VIEWPORT_TILES,
      height: VIEWPORT_TILES,
    });
    expect(undo).toBeDisabled();

    fireEvent.click(redo);
    expect(screen.getByTestId('history-announcer')).toHaveTextContent(
      'Redid: changed the size',
    );
    fireEvent.click(redo);
    expect(written(onChange).size).toEqual({width: 12, height: 4});
    expect(redo).toBeDisabled();
  });

  it('keeps only the frame in the strip, not the scene’s properties', () => {
    // "Theme" was here, beside the sizes. It is a property of the scene rather
    // than the frame it is drawn inside, so it moved to the inspector with
    // nothing selected, where a reader looks for properties (`SceneInspector`).
    open();
    expect(screen.getByLabelText('Width')).toBeInTheDocument();
    expect(screen.getByLabelText('Height')).toBeInTheDocument();
    expect(screen.queryByLabelText('Theme')).toBeNull();
  });

  it('leaves the scene alone while a field is empty', () => {
    // Clearing a field to type a new number is one keystroke. `Number('')` is
    // 0, so this once collapsed the scene to a single tile mid-edit — and the
    // resize is what gets written to the file.
    const onChange = open();

    fireEvent.change(screen.getByLabelText('Width'), {target: {value: ''}});

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('stage')).toHaveAttribute(
      'data-size',
      `${VIEWPORT_TILES}x${VIEWPORT_TILES}`,
    );
  });

  it('keeps every placement when the scene shrinks', () => {
    // Shrinking is how an author trims a scene. Dropping the actors that fall
    // outside — silently, on a keystroke — would be the worse mistake: they are
    // visible past the border and can be dragged back or deleted deliberately.
    const onChange = open();

    fireEvent.change(screen.getByLabelText('Width'), {target: {value: '1'}});

    expect(written(onChange).actors).toHaveLength(2);
    expect(screen.getByTestId('stage')).toHaveAttribute('data-actors', '2');
  });

  it('will not take a size the canvas could not draw', () => {
    const onChange = open();

    fireEvent.change(screen.getByLabelText('Width'), {target: {value: '0'}});
    expect(written(onChange).size.width).toBe(1);

    fireEvent.change(screen.getByLabelText('Height'), {
      target: {value: '999999'},
    });
    expect(written(onChange).size.height).toBe(200);
  });
});

describe('a placement’s workspace, in the scene’s place', () => {
  it('opens for the placement, titled by its name and kind', () => {
    open();
    fireEvent.click(screen.getByRole('button', {name: 'Script'}));

    const script = screen.getByTestId('script');
    expect(script).toHaveAttribute('data-kind', 'placement');
    expect(script).toHaveAttribute('data-module', 'scenes/menu');
    expect(script).toHaveAttribute('data-placements', 'a,b');
    expect(script).toHaveAttribute('data-contents', 'null');
    expect(screen.getByText('a (Coin)')).toBeInTheDocument();
    expect(screen.queryByTestId('stage')).toBeNull();
  });

  it('writes what the workspace holds onto the placement, and comes back', () => {
    const onChange = open();
    fireEvent.click(screen.getByRole('button', {name: 'Script'}));

    fireEvent.click(screen.getByRole('button', {name: 'Edit'}));
    expect(written(onChange).actors[0].blocks).toEqual({
      blocks: {blocks: [{type: 'world_resume_game'}]},
    });
    expect(written(onChange).actors[1].blocks).toBeUndefined();

    fireEvent.click(screen.getByRole('button', {name: 'Back'}));
    expect(screen.getByTestId('stage')).toBeInTheDocument();
    expect(screen.queryByTestId('script')).toBeNull();
  });

  it('opens the scene’s own workspace too, and writes onto the scene', () => {
    const onChange = open();
    fireEvent.click(screen.getByRole('button', {name: 'Scene script'}));

    const script = screen.getByTestId('script');
    expect(script).toHaveAttribute('data-kind', 'scene');
    expect(script.querySelector('span')).toHaveTextContent('Scene');

    fireEvent.click(screen.getByRole('button', {name: 'Edit'}));
    expect(written(onChange).blocks).toEqual({
      blocks: {blocks: [{type: 'world_resume_game'}]},
    });
  });
});

describe('what a gated lab withholds', () => {
  const stage = () => screen.getByTestId('stage');

  it('is nothing when nothing gates the lab', () => {
    shelf = undefined;
    open();
    expect(stage()).toHaveAttribute('data-withheld', '');
  });

  it('is each affordance the shelf does not hold', () => {
    const held = new Set([
      'affordance:scene-layers',
      'affordance:scene-enhance',
    ]);
    shelf = {
      holds: unlock => held.has(`${unlock.kind}:${unlock.id}`),
      grantedBy: () => undefined,
    };
    open();
    expect(stage()).toHaveAttribute(
      'data-withheld',
      'scene-new-actor scene-open-kind scene-scripts',
    );
    shelf = undefined;
  });
});

describe('from the scene to a kind', () => {
  it('tells the stage which kinds have a file, by the name each declares', () => {
    open();
    expect(screen.getByTestId('stage')).toHaveAttribute('data-kinds', '2=Coin');
  });

  it('asks the lab for the Enhance checklist on that kind’s file', () => {
    open();
    fireEvent.click(screen.getByRole('button', {name: 'Enhance kind'}));
    expect(requestActorEnhance).toHaveBeenCalledWith({
      kind: 'actor',
      path: 'actors/coin',
      name: 'Coin',
    });
  });

  it('makes the kind’s file the active tab', () => {
    open();
    fireEvent.click(screen.getByRole('button', {name: 'Open kind'}));
    const written = updateSources.mock.calls.at(-1)![0] as {
      source: MultiFileSource;
    };
    expect(written.source.files['2'].active).toBe(true);
    expect(written.source.files['4'].active).not.toBe(true);
  });
});

describe('`Add New Actor` on the palette', () => {
  const tile = (name: string) => screen.getByRole('button', {name});
  beforeEach(() => requestActorCreate.mockClear());

  it('asks the lab for the Actor Creator, and takes the new kind in hand', async () => {
    shelf = undefined;
    created = 'actors/coin';
    open();
    expect(tile('Coin')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(tile('Add New Actor'));
    expect(requestActorCreate).toHaveBeenCalled();
    // What was made is what is about to be placed.
    await vi.waitFor(() =>
      expect(tile('Coin')).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  it('leaves the hand as it was when the learner backs out', async () => {
    created = undefined;
    open();
    fireEvent.click(tile('Add New Actor'));
    await Promise.resolve();
    expect(tile('Coin')).toHaveAttribute('aria-pressed', 'false');
  });

  it('is drawn disabled when the shelf withholds it', () => {
    shelf = {
      holds: unlock =>
        !(unlock.kind === 'affordance' && unlock.id === 'scene-new-actor'),
      grantedBy: () => undefined,
    };
    open();
    // Where it was, focusable, inert, and saying why.
    const button = tile('Add New Actor');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(
      document.getElementById(button.getAttribute('aria-describedby')!),
    ).toHaveTextContent('Not unlocked yet');
    fireEvent.click(button);
    expect(requestActorCreate).not.toHaveBeenCalled();
    shelf = undefined;
  });

  it('wears a lock that names the lesson, and a press leads to it', () => {
    const openTree = vi.fn();
    shelf = {
      holds: unlock =>
        !(unlock.kind === 'affordance' && unlock.id === 'scene-new-actor'),
      grantedBy: () => 'not-a-tile',
      openTree,
    };
    open();
    const button = tile('Add New Actor');
    // Not a line of text beside it: the sentence is out of sight until asked.
    expect(screen.queryByRole('button', {name: /Unlocked by/})).toBeNull();
    expect(
      document.getElementById(button.getAttribute('aria-describedby')!),
    ).toHaveTextContent('Unlocked by: not-a-tile');
    fireEvent.click(button);
    expect(requestActorCreate).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', {name: 'Locked'});
    expect(dialog).toHaveTextContent('Unlocked by: not-a-tile');
    fireEvent.click(within(dialog).getByRole('button', {name: 'Go to lesson'}));
    expect(openTree).toHaveBeenCalledWith('not-a-tile');
    shelf = undefined;
  });
});

describe('Show me, while a script is open', () => {
  it('is refused a selection: a reveal never leaves a learner’s script', async () => {
    const {reveal} = await import('../../callouts/reveal');
    open();
    // With the scene up, the (stand-in) stage answers nothing here.
    expect(reveal({kind: 'placement', named: 'Coin'})).toBeUndefined();

    fireEvent.click(screen.getByRole('button', {name: 'Script'}));
    expect(screen.getByTestId('script')).toBeInTheDocument();
    expect(reveal({kind: 'placement', named: 'Coin'})).toBe(false);

    fireEvent.click(screen.getByRole('button', {name: 'Back'}));
    expect(reveal({kind: 'placement', named: 'Coin'})).toBeUndefined();
  });

  it('marks the palette and its tiles as places', () => {
    open();
    expect(screen.getByRole('button', {name: 'Coin'})).toHaveAttribute(
      'data-callout',
      'scene.palette:Coin',
    );
    expect(screen.getByRole('button', {name: 'Add New Actor'})).toHaveAttribute(
      'data-callout',
      'scene.newActor',
    );
  });
});

describe('the Main Screen of a level whose work is in blocks', () => {
  const openScreen = () =>
    render(
      <SceneEditor
        fileId="4"
        initialContents={CONTENTS}
        language="screen"
        isReadOnly={false}
        onChange={vi.fn()}
        document={screenFileDocument}
      />,
    );

  beforeEach(() => {
    levelData = undefined;
  });

  it('opens on the screen’s code, as a world opened on its World view', () => {
    levelData = {worldView: 'world'};
    openScreen();
    expect(screen.getByTestId('script')).toHaveAttribute('data-kind', 'screen');
  });

  it('opens on the screen itself otherwise', () => {
    openScreen();
    expect(screen.queryByTestId('script')).toBeNull();
  });
});

describe('the column beside the stage (specs/PROPERTIES_PANEL_PLAN.md)', () => {
  const GAME = JSON.stringify({
    type: 'scene',
    name: 'Tapper',
    size: {width: 10, height: 10},
    tile: {width: 32, height: 32},
    actors: [],
    properties: [{name: 'score', type: 'number', value: '0'}],
  });
  const withGame = (run: () => void) => {
    const held = SOURCE.files['4'].contents;
    SOURCE.files['4'].contents = GAME;
    try {
      run();
    } finally {
      SOURCE.files['4'].contents = held;
    }
  };
  beforeEach(() => updateSources.mockClear());

  it('offers a scene the World, written to the Main Screen’s file', () => {
    withGame(() => {
      open();
      // Nothing selected: the column is the Toolbox, and the World and the
      // Scene are in it, to pick.
      expect(
        screen.getByRole('heading', {name: 'Toolbox'}),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', {name: 'Scene'})).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', {name: 'World'}));
      expect(
        screen.getByRole('heading', {name: 'Modifying World'}),
      ).toBeInTheDocument();
      expect(screen.getByTestId('world-name')).toHaveTextContent('Tapper');
      expect(screen.getByTestId('stage')).toHaveAttribute('data-page', 'world');
      fireEvent.click(screen.getByRole('button', {name: 'Set score'}));
      const {source} = updateSources.mock.calls.at(-1)![0] as {
        source: MultiFileSource;
      };
      expect(JSON.parse(source.files['4'].contents!).properties).toEqual([
        expect.objectContaining({name: 'score', value: '30'}),
      ]);
      // Let go of the World, and pick the Scene from the Toolbox.
      fireEvent.click(screen.getByRole('button', {name: 'Unselect World'}));
      fireEvent.click(screen.getByRole('button', {name: 'Scene'}));
      expect(screen.getByTestId('stage')).toHaveAttribute('data-page', 'scene');
      // Its effects are the other face: the world's, while this scene is loaded.
      fireEvent.click(screen.getByRole('button', {name: 'Effects'}));
      expect(screen.getByTestId('stage')).toHaveAttribute(
        'data-facet',
        'effects',
      );
      // Let go of it, and the Toolbox is back.
      fireEvent.click(screen.getByRole('button', {name: 'Unselect Scene'}));
      expect(
        screen.getByRole('heading', {name: 'Toolbox'}),
      ).toBeInTheDocument();
    });
  });

  it('gives a screen no World, and only interface actors', () => {
    withGame(() => {
      render(
        <SceneEditor
          fileId="4"
          initialContents={GAME}
          language="screen"
          document={screenFileDocument}
          isReadOnly={false}
          onChange={vi.fn()}
        />,
      );
      expect(screen.queryByTestId('world-name')).toBeNull();
      expect(screen.getByTestId('stage')).toHaveAttribute(
        'data-screen-name',
        'Tapper',
      );
      expect(screen.queryByRole('button', {name: 'Game'})).toBeNull();
      fireEvent.click(screen.getByRole('button', {name: 'Screen'}));
      expect(
        screen.getByRole('heading', {name: 'Modifying Screen'}),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {name: 'Unselect Screen'}),
      ).toBeInTheDocument();
    });
  });
});

describe('a starter level (specs/STARTER_MODE_PLAN.md)', () => {
  const openScreen = () =>
    render(
      <SceneEditor
        fileId="4"
        initialContents={CONTENTS}
        language="screen"
        isReadOnly={false}
        onChange={vi.fn()}
        document={screenFileDocument}
      />,
    );
  /** The controls the mode leaves out, by the names they are found by. */
  const chrome = () => ({
    width: screen.queryByLabelText('Width'),
    add: screen.queryByRole('button', {name: 'Add New Actor'}),
    height: screen.queryByLabelText('Height'),
  });

  afterEach(() => {
    levelData = undefined;
  });

  it('has them in the lab as it is', () => {
    levelData = undefined;
    openScreen();
    for (const [name, found] of Object.entries(chrome())) {
      expect(found, name).not.toBeNull();
    }
    expect(screen.getByRole('button', {name: 'Undo'})).toBeInTheDocument();
  });

  it('leaves out the editor’s chrome, and keeps undo', () => {
    levelData = {interface: 'place'};
    openScreen();
    for (const [name, found] of Object.entries(chrome())) {
      expect(found, name).toBeNull();
    }
    expect(screen.getByRole('button', {name: 'Undo'})).toBeInTheDocument();
  });

  it('shows the project’s scenes under the stage, and only there', () => {
    openScreen();
    expect(screen.queryByRole('navigation', {name: 'Scenes'})).toBeNull();
  });

  it('shows them on a starter level', () => {
    levelData = {interface: 'place'};
    openScreen();
    expect(
      screen.getByRole('navigation', {name: 'Scenes'}),
    ).toBeInTheDocument();
  });

  it('shows the game’s card with no actor in hand, past the place tier', () => {
    levelData = {interface: 'place'};
    openScreen();
    expect(screen.queryByRole('region', {name: 'The game'})).toBeNull();
  });

  it('shows the game’s code from a scene, on a level with events', () => {
    levelData = {interface: 'verbs'};
    openScreen();
    expect(screen.queryByRole('button', {name: 'Code'})).toBeNull();
  });

  it('offers Scene and Code there, the code the Main Screen’s', () => {
    levelData = {interface: 'events'};
    openScreen();
    fireEvent.click(screen.getByRole('button', {name: 'Code'}));
    const script = screen.getByTestId('script');
    expect(script).toHaveAttribute('data-kind', 'screen');
    expect(script).toHaveAttribute('data-module', 'screens/main');
    // The lab's panel head, with the workspace's own undo in it.
    expect(
      screen.getByRole('heading', {name: 'Workspace'}),
    ).toBeInTheDocument();
    expect(screen.getByText('code undo')).toBeInTheDocument();
    // The way back is the same toggle, in that head.
    fireEvent.click(screen.getByRole('button', {name: 'Scene'}));
    expect(screen.queryByTestId('script')).toBeNull();
  });

  it('heads the stage Workspace, with undo and no place switcher', () => {
    levelData = {interface: 'events'};
    openScreen();
    expect(
      screen.getByRole('heading', {name: 'Workspace'}),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Undo'})).toBeInTheDocument();
  });

  it('keeps the size of what is put down off the toolbox', () => {
    // It is on the stage's bar, with the kind in hand (`StarterChoices`).
    levelData = {interface: 'place'};
    openScreen();
    expect(
      screen.queryByRole('group', {name: 'Size of what you put down'}),
    ).toBeNull();
    expect(screen.queryByRole('button', {name: 'Medium'})).toBeNull();
  });

  it('shows it on a level with verbs', () => {
    levelData = {interface: 'verbs'};
    openScreen();
    expect(screen.getByRole('region', {name: 'The game'})).toBeInTheDocument();
  });

  it('shows a placement’s card when it is clicked on the stage', () => {
    levelData = {interface: 'verbs'};
    openScreen();
    fireEvent.click(screen.getByRole('button', {name: 'Select a placement'}));
    expect(screen.queryByRole('region', {name: 'The game'})).toBeNull();
    // Game rules goes back to the game's, and lets go of the stage.
    fireEvent.click(screen.getByRole('button', {name: 'Game rules'}));
    expect(screen.getByRole('region', {name: 'The game'})).toBeInTheDocument();
    expect(screen.getByTestId('stage')).toHaveAttribute('data-let-go', '1');
  });

  it('offers the camera’s card once the scene is bigger than the viewport', () => {
    levelData = {interface: 'verbs'};
    openScreen();
    const camera = () => screen.queryByRole('button', {name: 'Camera'});
    expect(camera()).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Grow the scene'}));
    fireEvent.click(camera()!);
    expect(screen.getByRole('region', {name: 'Camera'})).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {name: 'The camera…'}),
    ).toBeInTheDocument();
    // An actor chosen puts the camera away; Game rules goes to the game's.
    fireEvent.click(screen.getByRole('button', {name: 'Select a placement'}));
    expect(screen.queryByRole('region', {name: 'Camera'})).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Game rules'}));
    expect(screen.getByRole('region', {name: 'The game'})).toBeInTheDocument();
  });
});
