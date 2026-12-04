// The actors of a project, to move between: what the Actors mode's header
// name opens, and what the mode opens on when no actor has been yet
// (specs/SHELL_PLAN.md, "Modes").
//
// Game actors and interface actors in sections of their own, as the map's
// palette has them on tabs, each with New Actor asking the Creator for that
// kind (`requestActorCreate`). Each is a row, its picture small beside its
// name: an actor is told apart at a glance, and a big one says no more.

import {useEffect, useMemo, useRef, useState} from 'react';

import {activateFile} from '@code-dot-org/codebridge';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {actorPicture} from '../../blockly/actorAbout';
import {projectActorIcons} from '../../blockly/actorIconMeta';
import {actorIconImage} from '../../blockly/actorIcons';
import {
  addActorThumbnails,
  onActorPictures,
} from '../../blockly/actorThumbnails';
import {fileIdForModule} from '../../blockly/openModule';
import {projectActorOptions} from '../../blockly/projectModules';
import {requestFileAct} from '../../files/fileActs';
import {Switcher, type SwitcherItem} from '../../layout/Switcher';
import {gameModuleOf} from '../../mainWorld';
import {pathFor} from '../../runtime/fileIds';
import {projectFiles} from '../../runtime/projectFiles';
import {useWorldRuntime} from '../../runtime/WorldRuntimeContext';
import {purposeOf, type ActorPurpose} from '../actorPurpose';
import {requestActorCreate} from '../create/actorCreate';

export interface ActorSwitcherProps {
  /** The actor's file open now, if one is. */
  currentId?: string;
  onClose: () => void;
  isReadOnly: boolean;
}

export const ActorSwitcher = ({
  currentId,
  onClose,
  isReadOnly,
}: ActorSwitcherProps) => {
  const {currentSources, updateSources} = useSources<MultiFileSource>();
  const source = currentSources.source;
  const files = useMemo(() => projectFiles(source), [source]);
  const options = useMemo(() => projectActorOptions(files), [files]);
  // The pictures are the sandbox's, and may not have been asked for yet:
  // ask for the missing ones, and draw again as they arrive.
  const [pictures, setPictures] = useState(0);
  useEffect(() => onActorPictures(() => setPictures(seen => seen + 1)), []);
  const {getActorInfo, hasCompiled} = useWorldRuntime();
  const infoFn = useRef(getActorInfo);
  infoFn.current = getActorInfo;
  useEffect(() => {
    const worldPath = gameModuleOf(files);
    const missing = options
      .map(([, path]) => path)
      .filter(path => !actorPicture(path));
    if (hasCompiled && worldPath && missing.length) {
      void infoFn
        .current(missing, worldPath)
        .then(info => addActorThumbnails(info.thumbnails));
    }
  }, [files, options, hasCompiled]);
  const byPurpose = useMemo(() => {
    // Read from the files, as the map's palette reads them: the icons the
    // shared registry holds are set by a code editor, and none may be open.
    const icons = projectActorIcons(files);
    const all = options.flatMap(([name, path]) => {
      // An option's value is the file's id (`fileIds`); a path, in a map of
      // files written by hand.
      const fileId = source.files[path] ? path : fileIdForModule(source, path);
      return fileId
        ? [
            {
              item: {
                fileId,
                name,
                // An actor that chose an icon is known by it, as on the map.
                picture:
                  actorIconImage(icons[path] ?? '') ?? actorPicture(path),
              },
              purpose: purposeOf(files[`${pathFor(files, path)}.actor`]),
            },
          ]
        : [];
    });
    const of = (purpose: ActorPurpose): SwitcherItem[] =>
      all
        .filter(one => one.purpose === purpose)
        .map(one => one.item)
        .sort((a, b) => a.name.localeCompare(b.name));
    return {game: of('game'), interface: of('interface')};
    // `pictures` is what changes when the pictures do.
  }, [source, files, options, pictures]);

  const open = (fileId: string) => {
    onClose();
    updateSources({...currentSources, source: activateFile(source, fileId)});
  };
  /**
   * Ask the Creator for one, and open what it makes: through the file acts,
   * which read the project as it is then, with the new actor in it.
   */
  const make = (purpose: ActorPurpose) => {
    onClose();
    void requestActorCreate(purpose).then(path => {
      if (path) {
        void requestFileAct({act: 'open', path: `${path}.actor`});
      }
    });
  };

  return (
    <Switcher
      title="Actors"
      sections={[
        {
          title: 'Game actors',
          icon: 'user',
          items: byPurpose.game,
          list: true,
          adds: [{label: 'New game actor', onAdd: () => make('game')}],
        },
        {
          title: 'Interface actors',
          icon: 'window-maximize',
          items: byPurpose.interface,
          list: true,
          adds: [
            {label: 'New interface actor', onAdd: () => make('interface')},
          ],
        },
      ]}
      currentId={currentId}
      onOpen={open}
      onClose={onClose}
      isReadOnly={isReadOnly}
    />
  );
};
