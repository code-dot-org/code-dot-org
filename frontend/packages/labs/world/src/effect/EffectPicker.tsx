// The project's effects as rows to choose from, with New effect and the
// library at the foot: what the Effects mode's picker (`EffectSwitcher`) and
// the Actor Editor's Add Effect both open. Each row shows the effect's first
// frame, drawn here since the learner may have changed it, and runs while
// pointed at, as the library's rows do (`ImportEffectDialog`).

import {useMemo, useState} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {projectEffectFileOptions} from '../blockly/projectModules';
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

export interface EffectPickerProps {
  title: string;
  /** The effect's file open now, if one is. */
  currentId?: string;
  /** Module paths left out of the list. */
  hidden?: readonly string[];
  /** One chosen, by module path. */
  onPick: (path: string) => void;
  onNew: () => void;
  /**
   * One brought from the library, by module path, once it is written, with
   * the project that holds it: the sources a caller reads may not yet.
   */
  onImported: (path: string, source: MultiFileSource) => void;
  onClose: () => void;
  isReadOnly: boolean;
  /** The picture of the actor it is chosen for, to show each effect on. */
  own?: string;
}

export const EffectPicker = ({
  title,
  currentId,
  hidden,
  onPick,
  onNew,
  onImported,
  onClose,
  isReadOnly,
  own,
}: EffectPickerProps) => {
  const {currentSources, updateSources} = useSources<MultiFileSource>();
  const source = currentSources.source;
  const [shelf, setShelf] = useState(false);
  // By what it holds: a caller's array is new each render, and a new list
  // draws every still again.
  const left = (hidden ?? []).join('\n');
  const effects = useMemo(() => {
    const leftOut = new Set(left.split('\n'));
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
        return fileId && !leftOut.has(path)
          ? [{fileId, name, path, document}]
          : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [source, left]);
  const drawable = useMemo(
    () => effects.filter(effect => effect.document),
    [effects],
  );
  const documents = useMemo(
    () => drawable.map(effect => effect.document!),
    [drawable],
  );
  const paths = useMemo(() => drawable.map(effect => effect.path), [drawable]);
  const {previews, textures, canAnimate} = useEffectPreviews(
    documents,
    paths,
    own,
  );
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
          onImported(path, next);
        }}
        onCancel={onClose}
        own={own}
      />
    );
  }

  return (
    <Switcher
      title={title}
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
            {label: 'New effect', onAdd: onNew},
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
        const effect = effects.find(one => one.fileId === fileId);
        if (effect) {
          onPick(effect.path);
        }
      }}
      onClose={onClose}
      isReadOnly={isReadOnly}
    />
  );
};
