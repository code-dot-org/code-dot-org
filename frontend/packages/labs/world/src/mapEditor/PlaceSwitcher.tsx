// The Screens and Maps of a project, to move between, opened from the name
// at the head of the map editor (SIMPLE_INTERFACE.md, "Screen/Map Toolbar";
// specs/SHELL_PLAN.md, step 4).
//
// Each is its picture over its name: the place as the game shows it, kept
// beside it in the project (`placePicture`). One not yet opened since has
// no picture, and shows its kind's icon on a plain tile instead.

import {Switcher, type SwitcherItem} from '../layout/Switcher';

export type Place = SwitcherItem;

export interface PlaceSwitcherProps {
  screens: readonly Place[];
  maps: readonly Place[];
  /** The one open now, which is marked and not offered. */
  currentId: string;
  onOpen: (fileId: string) => void;
  onNew: (folder: 'screens' | 'maps') => void;
  onClose: () => void;
  isReadOnly: boolean;
}

export const PlaceSwitcher = ({
  screens,
  maps,
  currentId,
  onOpen,
  onNew,
  onClose,
  isReadOnly,
}: PlaceSwitcherProps) => (
  <Switcher
    title="Screens and Maps"
    sections={[
      {
        title: 'Screens',
        icon: 'display',
        items: screens,
        adds: [{label: 'New screen', onAdd: () => onNew('screens')}],
      },
      {
        title: 'Maps',
        icon: 'map',
        items: maps,
        adds: [{label: 'New map', onAdd: () => onNew('maps')}],
      },
    ]}
    currentId={currentId}
    onOpen={onOpen}
    onClose={onClose}
    isReadOnly={isReadOnly}
  />
);
