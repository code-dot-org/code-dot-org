// The Screens, or the Scenes, of a project, to move between: what the name at
// the head of the scene editor opens, and what the Scenes mode opens on when no
// scene has been yet (SIMPLE_INTERFACE.md, "Screen/Scene Toolbar";
// specs/SHELL_PLAN.md, step 4 and "Modes").
//
// Each is its picture over its name: the place as the game shows it, kept
// beside it in the project (`placePicture`). One not yet opened since has
// no picture, and shows its kind's icon on a plain tile instead.

import {activateFile, shouldShowFile} from '@code-dot-org/codebridge';
import type {MultiFileSource, ProjectFile} from '@code-dot-org/core/api';

import {requestFileAct} from '../files/fileActs';
import {fileLabel} from '../files/fileLabel';
import {useWorldSources} from '../files/useWorldSources';
import {Switcher, type SwitcherItem} from '../layout/Switcher';
import {pictureOf} from '../pictures/pictureRegistry';

import {byOrder, sceneOrderOf} from './sceneOrder';

export type Place = SwitcherItem;

/** Which places: a world is what a Main Screen was, and is a screen. */
export type PlaceKind = 'screens' | 'scenes';

const KINDS = {
  screens: {
    title: 'Screens',
    icon: 'display',
    add: 'New screen',
    files: /\.(screen|world)$/,
  },
  scenes: {
    title: 'Scenes',
    icon: 'table-cells',
    add: 'New scene',
    files: /\.scene$/,
  },
} as const;

/** The project's places of one kind: scenes in their order, the rest by name. */
export const placesOf = (source: MultiFileSource, kind: PlaceKind): Place[] =>
  Object.values(source.files)
    .filter(
      (file: ProjectFile) =>
        shouldShowFile(file) && KINDS[kind].files.test(file.name),
    )
    .map(file => ({
      fileId: file.id,
      name: fileLabel(file),
      picture: pictureOf(file.id),
      order: kind === 'scenes' ? sceneOrderOf(file.contents) : undefined,
    }))
    .sort(byOrder)
    .map(({fileId, name, picture}) => ({fileId, name, picture}));

export interface PlaceSwitcherProps {
  kind: PlaceKind;
  places: readonly Place[];
  /** The one open now, which is marked and not offered. */
  currentId?: string;
  onOpen: (fileId: string) => void;
  onNew: (folder: PlaceKind) => void;
  onClose: () => void;
  isReadOnly: boolean;
  /** More ways to a place, after New: the screen picker's Import. */
  more?: ReadonlyArray<{label: string; onAdd: () => void}>;
}

export const PlaceSwitcher = ({
  kind,
  places,
  currentId,
  onOpen,
  onNew,
  onClose,
  isReadOnly,
  more = [],
}: PlaceSwitcherProps) => (
  <Switcher
    title={KINDS[kind].title}
    sections={[
      {
        title: KINDS[kind].title,
        icon: KINDS[kind].icon,
        items: places,
        adds: [{label: KINDS[kind].add, onAdd: () => onNew(kind)}, ...more],
      },
    ]}
    currentId={currentId ?? ''}
    onOpen={onOpen}
    onClose={onClose}
    isReadOnly={isReadOnly}
  />
);

/** The Scenes mode's picker, for when no scene has been open (`ModeSwitcher`). */
export const SceneSwitcher = ({
  onClose,
  isReadOnly,
}: {
  onClose: () => void;
  isReadOnly: boolean;
}) => {
  const {currentSources, updateSources} = useWorldSources();
  const source = currentSources.source;
  return (
    <PlaceSwitcher
      kind="scenes"
      places={placesOf(source, 'scenes')}
      onOpen={id => {
        onClose();
        updateSources({...currentSources, source: activateFile(source, id)});
      }}
      onNew={folder => {
        onClose();
        void requestFileAct({act: 'make', folder, answer: 'id'});
      }}
      onClose={onClose}
      isReadOnly={isReadOnly}
    />
  );
};
