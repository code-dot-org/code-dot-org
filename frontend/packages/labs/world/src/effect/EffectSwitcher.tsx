// The effects of a project, to move between: what the Effects mode's header
// name opens, and what the mode opens on when no effect has been yet
// (specs/SHELL_PLAN.md, "Modes").

import {useMemo, useState} from 'react';

import {activateFile} from '@code-dot-org/codebridge';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {projectEffectFileOptions} from '../blockly/projectModules';
import {requestFileAct} from '../files/fileActs';
import {Switcher} from '../layout/Switcher';
import {refreshFor} from '../library/refreshRegistries';
import {fileIdAt, projectFiles} from '../runtime/projectFiles';

import {ImportEffectDialog} from './ImportEffectDialog';
import {importStockEffect} from './importStockEffect';

export interface EffectSwitcherProps {
  /** The effect's file open now, if one is. */
  currentId?: string;
  onClose: () => void;
  isReadOnly: boolean;
}

export const EffectSwitcher = ({
  currentId,
  onClose,
  isReadOnly,
}: EffectSwitcherProps) => {
  const {currentSources, updateSources} = useSources<MultiFileSource>();
  const source = currentSources.source;
  const [shelf, setShelf] = useState(false);
  const items = useMemo(
    () =>
      projectEffectFileOptions(projectFiles(source))
        .flatMap(([name, path]) => {
          const fileId = fileIdAt(source, `${path}.effect`);
          return fileId ? [{fileId, name}] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [source],
  );

  if (shelf) {
    return (
      <ImportEffectDialog
        onImport={effect => {
          const {source: next, path} = importStockEffect(source, effect);
          updateSources({...currentSources, source: next});
          refreshFor(next);
          onClose();
          void requestFileAct({act: 'open', path: `${path}.effect`});
        }}
        onCancel={onClose}
      />
    );
  }

  return (
    <Switcher
      title="Effects"
      sections={[
        {
          title: 'Effects',
          icon: 'wand-sparkles',
          items,
          list: true,
          adds: [
            {
              label: 'New effect',
              onAdd: () => {
                onClose();
                void requestFileAct({act: 'make', folder: 'effects'});
              },
            },
            {
              label: 'Add from the library',
              icon: 'book',
              onAdd: () => setShelf(true),
            },
          ],
        },
      ]}
      currentId={currentId}
      onOpen={fileId => {
        onClose();
        updateSources({
          ...currentSources,
          source: activateFile(source, fileId),
        });
      }}
      onClose={onClose}
      isReadOnly={isReadOnly}
    />
  );
};
