// The effects of a project, to move between: what the Effects mode's header
// name opens, and what the mode opens on when no effect has been yet
// (specs/SHELL_PLAN.md, "Modes"). Each row shows the effect's first frame,
// drawn here since the learner may have changed it, and runs while pointed
// at, as the library's rows do (`ImportEffectDialog`).

import {useMemo, useState} from 'react';

import {activateFile} from '@code-dot-org/codebridge';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {projectEffectFileOptions} from '../blockly/projectModules';
import {requestFileAct} from '../files/fileActs';
import {Switcher} from '../layout/Switcher';
import {refreshFor} from '../library/refreshRegistries';
import {fileIdAt, projectFiles} from '../runtime/projectFiles';

import styles from './effectSwitcher.module.css';
import {ImportEffectDialog} from './ImportEffectDialog';
import {importStockEffect} from './importStockEffect';
import {parseEffectDocument} from './model/schema';
import type {EffectDocument} from './model/types';
import {PreviewCanvas} from './preview/PreviewCanvas';
import {useEffectPreviews} from './useEffectPreviews';

/** How big a row's picture is drawn, in CSS pixels (`switcher.module.css`). */
const ROW_PICTURE = 40;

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
  const effects = useMemo(() => {
    const files = projectFiles(source);
    return projectEffectFileOptions(files)
      .flatMap(([name, path]) => {
        const fileId = fileIdAt(source, `${path}.effect`);
        let document: EffectDocument | null = null;
        try {
          document = parseEffectDocument(files[`${path}.effect`] ?? '');
        } catch {
          document = null; // listed by name, with the section's icon
        }
        return fileId ? [{fileId, name, path, document}] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [source]);
  const drawable = useMemo(
    () => effects.filter(effect => effect.document),
    [effects],
  );
  const documents = useMemo(
    () => drawable.map(effect => effect.document!),
    [drawable],
  );
  const paths = useMemo(() => drawable.map(effect => effect.path), [drawable]);
  const {previews, textures, canAnimate} = useEffectPreviews(documents, paths);
  const at = (fileId: string) =>
    drawable.findIndex(effect => effect.fileId === fileId);
  const items = effects.map(({fileId, name}) => ({
    fileId,
    name,
    picture: previews[at(fileId)]?.still ?? undefined,
  }));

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
          live: canAnimate
            ? item => {
                const index = at(item.fileId);
                return (
                  <span className={styles.running} aria-hidden="true">
                    <PreviewCanvas
                      className={styles.live}
                      fragmentSource={previews[index]?.fragmentSource ?? null}
                      texture={textures[index] ?? null}
                      parameters={previews[index]?.parameters}
                      size={ROW_PICTURE}
                      label={item.name}
                    />
                  </span>
                );
              }
            : undefined,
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
