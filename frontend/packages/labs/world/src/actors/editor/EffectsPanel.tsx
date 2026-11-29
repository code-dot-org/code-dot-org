// A list of effects to edit: the Actor Editor's Effects tab, and the same for
// a placement in a map or screen, the World, or the screen. Each effect has
// its square, its name, Open, Move up and down, Remove, Enabled and its
// settings; Add Effect opens the Effects picker. Returned as the list and the
// foot apart, so an editor can pin the foot where its other buttons are.

import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {SortableContext, verticalListSortingStrategy} from '@dnd-kit/sortable';
import {Button, Typography} from '@mui/material';
import {useMemo, useState, type ReactNode} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useSources} from '@code-dot-org/lab/contexts';

import {useProjectImages} from '../../appearance/useProjectImages';
import {EffectPicker} from '../../effect/EffectPicker';
import {EffectThumb} from '../../effect/EffectThumb';
import {parseEffectDocument} from '../../effect/model/schema';
import type {EffectDocument} from '../../effect/model/types';
import {useEffectPreviews} from '../../effect/useEffectPreviews';
import {effectTrack, knobTrack} from '../../engine/core/keyframes';
import {requestFileAct} from '../../files/fileActs';
import {fileLabel} from '../../files/fileLabel';
import {IconAction} from '../../mapEditor/IconAction';
import {useAfterImport} from '../../mapEditor/useAfterImport';
import {projectFiles, projectImagePaths} from '../../runtime/projectFiles';
import type {ActorEffect, Block} from '../actorData';

import styles from './actorEditor.module.css';
import {
  addEffect,
  effectParamId,
  effectPictures,
  effectSettings,
  effectValues,
  moveEffect,
  placeEffect,
  removeEffect,
  setEffectSetting,
  switchEffect,
  withEffectValues,
} from './actorEdits';
import {useAnnouncer} from './MemberParts';
import {SortableEffect} from './SortableEffect';
import {TrackLink} from './TrackLink';
import {ValueField} from './ValueField';

const effectDocumentOf = (contents: string): EffectDocument | null => {
  try {
    return parseEffectDocument(contents);
  } catch {
    return null;
  }
};

const capitalize = (text: string) =>
  text ? text[0].toUpperCase() + text.slice(1) : text;

export interface EffectsPanelProps {
  effects: readonly ActorEffect[];
  onEffects: (effects: ActorEffect[]) => void;
  /** The picture each effect's square is drawn on, when it has one. */
  own?: string;
  /** What the list says when it is empty. */
  empty: string;
  /** Offer each effect the background alone: a map's own effects. */
  backgroundOption?: boolean;
  isReadOnly: boolean;
}

export interface EffectsPanel {
  list: ReactNode;
  /** Add Effect, and the picker it opens; nothing when read-only. */
  foot: ReactNode;
  /** An effect's name, by module path, as the project calls it. */
  effectNamed: (effect: string) => string;
}

export function useEffectsPanel({
  effects,
  onEffects,
  own,
  empty,
  backgroundOption = false,
  isReadOnly,
}: EffectsPanelProps): EffectsPanel {
  const {currentSources} = useSources<MultiFileSource>();
  const files = useMemo(
    () => projectFiles(currentSources.source),
    [currentSources],
  );
  const holder = {effects: [...effects]};
  const edit = (next: {effects?: ActorEffect[]}) =>
    onEffects(next.effects ?? []);

  /** The project's effects, by module path, with what each is called. */
  const effectFiles = useMemo(
    () =>
      Object.entries(files)
        .filter(
          ([one]) => one.startsWith('effects/') && one.endsWith('.effect'),
        )
        .map(([one, held]) => {
          const document = effectDocumentOf(held);
          return {
            path: one.replace(/\.effect$/, ''),
            name: fileLabel({name: one.split('/').pop(), contents: held}),
            parameters: document?.parameters ?? [],
          };
        }),
    [files],
  );
  // The effects that can be drawn, for the squares on their rows, at their
  // settings. By their paths, rows and text: the list and the project are
  // read afresh each render, and a new list draws every still again.
  const effectsText = effects
    .map(
      one =>
        `${one.effect}\n${JSON.stringify(one.row ?? null)}\n${files[`${one.effect}.effect`] ?? ''}`,
    )
    .join('\0');
  const drawnEffects = useMemo(
    () =>
      (effectsText ? effectsText.split('\0') : []).flatMap(entry => {
        const [path, row] = entry.split('\n', 2);
        const document = effectDocumentOf(
          entry.slice(path.length + row.length + 2),
        );
        const effect = {
          effect: path,
          on: true,
          ...(JSON.parse(row) ? {row: JSON.parse(row) as Block} : {}),
        };
        return document
          ? [
              {
                path,
                document: withEffectValues(document, effectValues(effect)),
                pictures: effectPictures(effect),
              },
            ]
          : [];
      }),
    [effectsText],
  );
  const effectDocuments = useMemo(
    () => drawnEffects.map(one => one.document),
    [drawnEffects],
  );
  const effectPaths = useMemo(
    () => drawnEffects.map(one => one.path),
    [drawnEffects],
  );
  // An effect's picture may be any of the project's, a background's pattern
  // too: the game loads both under their file names.
  const effectPictureNames = useMemo(
    () =>
      [
        ...new Set(
          projectImagePaths(currentSources.source).map(
            one => one.split('/').pop()!,
          ),
        ),
      ].sort(),
    [currentSources],
  );
  const projectImages = useProjectImages(currentSources.source);
  // The project pictures each effect's picture settings name.
  const effectPictureImages = useMemo(
    () =>
      drawnEffects.map(
        one =>
          new Map(
            [...one.pictures].flatMap(([id, file]) =>
              projectImages[file] ? [[id, projectImages[file]] as const] : [],
            ),
          ),
      ),
    [drawnEffects, projectImages],
  );
  const effectPreviews = useEffectPreviews(
    effectDocuments,
    effectPaths,
    own,
    effectPictureImages,
  );

  const effectNamed = (effect: string) =>
    effectFiles.find(one => one.path === effect)?.name ??
    effect.split('/').pop() ??
    effect;
  const {said, say} = useAnnouncer();
  /** Move an effect to a place in the list, and say where it went. */
  const moveEffectTo = (effect: string, to: number) => {
    const count = effects.length;
    const name = effectNamed(effect);
    if (to < 0 || to >= count) {
      say(`${name} is already ${to < 0 ? 'first' : 'last'}.`);
      return;
    }
    edit(moveEffect(holder, effect, to));
    say(`${name} moved to ${to + 1} of ${count}.`);
  };
  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 4}}),
  );
  /** The effect whose row is pointed at or focused, which runs. */
  const [running, setRunning] = useState<string | null>(null);
  const stop = (effect: string) =>
    setRunning(at => (at === effect ? null : at));
  const addEffectAt = (effect: string) => {
    const file = effectFiles.find(one => one.path === effect);
    if (file) {
      edit(addEffect(holder, effect, file.parameters));
    }
  };
  // An effect brought from the shelf, or made here, is added once the
  // project holds it; one made here is then opened in the effect editor, a
  // step on the trail (`fileActs`).
  const importEffectThen = useAfterImport<{open: boolean} | undefined>(
    effectFiles.map(one => one.path),
    (effect, then) => {
      addEffectAt(effect);
      if (then?.open) {
        void requestFileAct({act: 'open', path: `${effect}.effect`});
      }
    },
  );
  const [picking, setPicking] = useState(false);

  const list = (
    <div className={styles.groups}>
      {effects.length === 0 && (
        <Typography
          variant="body3"
          component="p"
          className={`${styles.note} ${styles.group}`}
        >
          {empty}
        </Typography>
      )}
      {effects.length > 1 && (
        <Typography
          variant="body3"
          component="p"
          className={`${styles.note} ${styles.group}`}
        >
          Effects are drawn top first: each one works on the picture the one
          above it made, so moving them can change the look.
        </Typography>
      )}
      <div className={styles.announcer} role="status" aria-live="polite">
        {said}
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        // Our own region says each move, by name.
        accessibility={{
          announcements: {
            onDragStart: () => undefined,
            onDragOver: () => undefined,
            onDragEnd: () => undefined,
            onDragCancel: () => undefined,
          },
          screenReaderInstructions: {draggable: ''},
        }}
        onDragEnd={({active, over}: DragEndEvent) => {
          const to = effects.findIndex(one => one.effect === over?.id);
          if (over && to >= 0) {
            moveEffectTo(String(active.id), to);
          }
        }}
      >
        <SortableContext
          items={effects.map(one => one.effect)}
          strategy={verticalListSortingStrategy}
        >
          {effects.map((effect, at, all) => (
            // Pointing or focus only runs the square's preview, which is
            // hidden from readers; nothing is done.
            <SortableEffect
              key={effect.effect}
              id={effect.effect}
              isReadOnly={isReadOnly}
              className={styles.group}
              aria-label={effectNamed(effect.effect)}
              onMouseEnter={() => setRunning(effect.effect)}
              onMouseLeave={() => stop(effect.effect)}
              onFocus={() => setRunning(effect.effect)}
              onBlur={() => stop(effect.effect)}
            >
              {handle => (
                <>
                  <div className={styles.groupHead}>
                    {/* Dragged by its picture and name; the buttons beside
                        are the other way (2.5.7). */}
                    <div
                      ref={handle.ref}
                      {...handle.listeners}
                      className={`${styles.effectName} ${handle.className}`}
                    >
                      <EffectThumb
                        preview={
                          effectPreviews.previews[
                            effectPaths.indexOf(effect.effect)
                          ]
                        }
                        texture={
                          effectPreviews.textures[
                            effectPaths.indexOf(effect.effect)
                          ] ?? null
                        }
                        running={
                          effectPreviews.canAnimate && running === effect.effect
                        }
                        label={effectNamed(effect.effect)}
                      />
                      <Typography variant="body2" component="h3">
                        {effectNamed(effect.effect)}
                      </Typography>
                    </div>
                    <div className={styles.groupActions}>
                      {/* The effect itself, opened in the effect editor, a
                          step on the trail; then this use of it. */}
                      <IconAction
                        label={`Open ${effectNamed(effect.effect)}`}
                        icon="arrow-up-right-from-square"
                        onClick={() =>
                          void requestFileAct({
                            act: 'open',
                            path: `${effect.effect}.effect`,
                          })
                        }
                      />
                      {/* Moving without a drag (2.5.7). Never disabled at an
                          end, which would drop the focus; there it says so. */}
                      {!isReadOnly && all.length > 1 && (
                        <>
                          <IconAction
                            label={`Move ${effectNamed(effect.effect)} up`}
                            icon="arrow-up"
                            onClick={() => moveEffectTo(effect.effect, at - 1)}
                          />
                          <IconAction
                            label={`Move ${effectNamed(effect.effect)} down`}
                            icon="arrow-down"
                            onClick={() => moveEffectTo(effect.effect, at + 1)}
                          />
                        </>
                      )}
                      {/* Off this one; the effect stays in the project. */}
                      {!isReadOnly && (
                        <IconAction
                          label={`Remove ${effectNamed(effect.effect)}`}
                          icon="trash"
                          onClick={() =>
                            edit(removeEffect(holder, effect.effect))
                          }
                        />
                      )}
                    </div>
                  </div>
                  {/* How it starts; code and animations turn it on and off
                      while the game runs. */}
                  <ValueField
                    name={`effect-${effect.effect}-on`}
                    label="Enabled"
                    type="boolean"
                    value={String(effect.on)}
                    isReadOnly={isReadOnly}
                    onValue={text =>
                      edit(switchEffect(holder, effect.effect, text === 'true'))
                    }
                  />
                  <TrackLink
                    property={effectTrack(effect.effect)}
                    label={effectNamed(effect.effect)}
                  />
                  {backgroundOption && (
                    <ValueField
                      name={`effect-${effect.effect}-background`}
                      label="Background only"
                      type="boolean"
                      value={String(effect.background === true)}
                      isReadOnly={isReadOnly}
                      onValue={text =>
                        edit(
                          placeEffect(holder, effect.effect, text === 'true'),
                        )
                      }
                    />
                  )}
                  {effectSettings(effect).map(setting => (
                    <div
                      key={`${setting.param}-${setting.socket}`}
                      className={styles.property}
                    >
                      <ValueField
                        name={`effect-${effect.effect}-${setting.param}-${setting.socket}`}
                        label={capitalize(setting.label)}
                        type={setting.type}
                        value={setting.value}
                        range={setting.range}
                        alpha={setting.alpha}
                        pictures={effectPictureNames}
                        isReadOnly={isReadOnly}
                        onValue={text =>
                          edit(
                            setEffectSetting(
                              holder,
                              effect.effect,
                              setting,
                              text,
                            ),
                          )
                        }
                      />
                      <TrackLink
                        property={knobTrack(
                          effect.effect,
                          effectParamId(effect, setting.param),
                        )}
                        label={`${effectNamed(effect.effect)}: ${setting.label}`}
                      />
                    </div>
                  ))}
                </>
              )}
            </SortableEffect>
          ))}
        </SortableContext>
      </DndContext>
    </div>
  );

  const foot = isReadOnly ? null : (
    <>
      <Button
        variant="outlined"
        color="secondary"
        size="small"
        fullWidth
        aria-haspopup="dialog"
        startIcon={<FontAwesomeV6Icon iconName="plus" iconStyle="solid" />}
        onClick={() => setPicking(true)}
      >
        Add Effect
      </Button>
      {picking && (
        <EffectPicker
          title="Add Effect"
          own={own}
          hidden={effects.map(one => one.effect)}
          onPick={path => {
            setPicking(false);
            addEffectAt(path);
          }}
          onNew={() => {
            setPicking(false);
            importEffectThen(
              () =>
                requestFileAct({
                  act: 'make',
                  folder: 'effects',
                  open: false,
                  answer: 'name',
                }).then(
                  made => made && `effects/${made.replace(/\.effect$/, '')}`,
                ),
              {open: true},
            );
          }}
          onImported={path => {
            setPicking(false);
            importEffectThen(() => Promise.resolve(path), undefined);
          }}
          onClose={() => setPicking(false)}
          isReadOnly={isReadOnly}
        />
      )}
    </>
  );

  return {list, foot, effectNamed};
}
