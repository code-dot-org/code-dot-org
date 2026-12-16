// The shelves a project imports from, mounted once for the whole lab.
//
// Five dialogs — effects, rules, actors, appearances (sprites, animations and
// backdrops) and sounds — each opened through the seam a Blockly field asks
// on (`blockly/libraryImport`). They lived in `BlocklyFileEditor`, which is
// where the only caller was: a dropdown's `(import…)` row, in a workspace that
// was on screen because a Blockly file was open.
//
// THAT STOPPED BEING THE ONLY CALLER. The file menus in the tab bar offer the
// same import for the same folder, and they are there whatever is open — an
// image, a scene, nothing at all. An editor that owns the dialogs can only open
// them while it is mounted, so `import a sound` from the Sound menu did
// nothing at all with a PNG in the editor: the seam has no handler registered,
// and a request with nobody listening resolves undefined, which is the right
// behavior for a headless generator and a silent failure here.
//
// So the dialogs are the LAB's, mounted beside the workspace rather than
// inside one editor, and both callers ask the same way. Nothing about the seam
// changed — this is the same registration, one level up, where it is always
// registered.
//
// WHAT DID NOT MOVE, and why: the sprite PICKER. It is not an import: it
// chooses a value for a field and can only be opened from a block, so it
// still lives in the editor, and reaches these shelves the way anything else
// does — by asking, and awaiting what comes back.
//
// THE RULES PANEL MOVED HERE TOO, later and for the same reason the shelves
// did: the scene editor's World inspector opens it, and is on screen while no
// Blockly editor is mounted at all (`blockly/rulesConfig`).

import {useCallback, useEffect, useRef, useState} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {setActorImportHandler} from '../actors/actorImport';
import {setActorEnhanceHandler} from '../actors/enhance/actorEnhance';
import {EnhanceActorDialog} from '../actors/enhance/EnhanceActorDialog';
import type {EnhanceTarget} from '../actors/enhance/enhancements';
import {ImportActorDialog} from '../actors/ImportActorDialog';
import {importStockActor} from '../actors/importStockActor';
import {purposeHere} from '../actors/PurposeFilter';
import type {StockActor} from '../actors/stock';
import {
  setAppearanceImportHandler,
  setStockBackgroundHandler,
  type AppearanceKind,
} from '../appearance/appearanceImport';
import {BackgroundLibraryDialog} from '../appearance/BackgroundLibraryDialog';
import {fetchStockBackground} from '../appearance/fetchStockBackground';
import {ImportAppearanceDialog} from '../appearance/ImportAppearanceDialog';
import {
  importStockAnimation,
  importStockBackground,
  importStockSprite,
} from '../appearance/importStock';
import {
  stockBackground,
  type StockAnimation,
  type StockBackground,
  type StockSprite,
} from '../appearance/stock';
import {effectWithheld} from '../blockly/domainBlocks';
import {
  setEffectImportHandler,
  setEffectPickHandler,
  setPlayEffectPickHandler,
} from '../blockly/effectImport';
import {
  setCameraRuleImportHandler,
  setRuleImportHandler,
} from '../blockly/ruleImport';
import {
  setRulesConfigHandler,
  type RulesConfigRequest,
} from '../blockly/rulesConfig';
import {EffectPicker} from '../effect/EffectPicker';
import {ImportEffectDialog} from '../effect/ImportEffectDialog';
import {importStockEffect} from '../effect/importStockEffect';
import {STOCK_EFFECTS, type StockEffect} from '../effect/stock';
import {requestFileAct} from '../files/fileActs';
import {useWorldSources} from '../files/useWorldSources';
import {effectLockedSays} from '../quests/catalogue';
import {ImportRuleDialog} from '../rules/ImportRuleDialog';
import {importStockRule} from '../rules/importStockRule';
import {removeRule, type HeldRule} from '../rules/removeRule';
import {RulesInPlayDialog} from '../rules/RulesInPlayDialog';
import type {StockRule} from '../rules/stock';
import {fileIdAt} from '../runtime/projectFiles';
import {ImportScreenDialog} from '../scenes/ImportScreenDialog';
import {importStockScene} from '../scenes/importStockScene';
import {setScreenImportHandler} from '../scenes/screenImport';
import type {StockScene} from '../scenes/stock';
import {fetchStockSound} from '../sound/fetchStockSound';
import {importStockSound} from '../sound/importStockSound';
import {SOUNDS_FOLDER} from '../sound/soundFiles';
import {setSoundImportHandler} from '../sound/soundImport';
import {SoundLibraryDialog, type OwnSound} from '../sound/SoundLibraryDialog';
import type {StockSound} from '../sound/stock';
import {importStockStyle} from '../styles/importStockStyle';
import {ImportStyleDialog} from '../styles/ImportStyleDialog';
import type {StockStyle} from '../styles/stock';
import {setStyleImportHandler} from '../styles/styleImport';

import {refreshFor} from './refreshRegistries';

/** The sounds a project holds, by file name, for the sound shelf. */
const ownSounds = (source: MultiFileSource): OwnSound[] => {
  const folder = Object.values(source.folders).find(
    one => one.name === SOUNDS_FOLDER,
  );
  return Object.values(source.files)
    .filter(file => folder && file.folderId === folder.id && file.url)
    .map(file => ({fileId: file.id, name: file.name, url: file.url!}))
    .sort((a, b) => a.name.localeCompare(b.name));
};

/** Which shelf is open. One at a time, which is what a modal means anyway. */
type Shelf =
  | 'effect'
  // …and the Actor Editor's effect picker, for an `add effect` block, with
  // the effect the block holds now.
  | {picking: string | undefined}
  // …and the stock one-shots a `play … on …` block chooses among.
  | {playing: string | undefined; fits: 'actor' | 'scene'}
  | 'rule'
  | 'actor'
  | 'screen'
  | 'style'
  | 'cameraRule'
  | AppearanceKind
  | 'sound'
  // …and the one that is not a shelf: enhancing carries the actor it is being
  // done to, chosen on that actor's row before anything opened.
  | {enhancing: EnhanceTarget}
  | null;

/** The stock effects a `play` block plays once, on an actor or the screen. */
const oneShotsFor = (fits: 'actor' | 'scene') =>
  STOCK_EFFECTS.filter(
    effect => effect.document.oneShot && effect.fits?.includes(fits),
  );

/** The one-shots not yet earned, each with the quest that pays it. */
const lockedOneShots = (): ReadonlyMap<string, string> =>
  new Map(
    [...oneShotsFor('actor'), ...oneShotsFor('scene')]
      .filter(effect => effectWithheld(effect.id))
      .map(effect => [effect.id, effectLockedSays(effect.id)]),
  );

/**
 * Mount the import shelves and register the seams they answer.
 *
 * Renders nothing until something asks. The host mounts one, high enough that
 * it outlives whichever editor is showing.
 */
export const LibraryImports = () => {
  const {currentSources, updateSources, replaceSources} = useWorldSources();
  const [shelf, setShelf] = useState<Shelf>(null);
  /** What the asker is waiting on: the value the field should take, or none. */
  const resolve = useRef<((value: string | undefined) => void) | null>(null);
  // Read at import time rather than captured, so the file is written against
  // the project as it stands when the learner chooses, not as it stood when
  // the dialog opened.
  const sourcesRef = useRef(currentSources);
  sourcesRef.current = currentSources;
  const updateSourcesRef = useRef(updateSources);
  updateSourcesRef.current = updateSources;

  /** A shelf, and the promise the asker waits on while it is open. */
  const open = useCallback(
    (which: Exclude<Shelf, null>) =>
      new Promise<string | undefined>(settle => {
        resolve.current = settle;
        setShelf(which);
      }),
    [],
  );

  const finish = useCallback((value: string | undefined) => {
    setShelf(null);
    resolve.current?.(value);
    resolve.current = null;
  }, []);

  useEffect(() => {
    setEffectImportHandler(() => open('effect'));
    setEffectPickHandler(current => open({picking: current}));
    setPlayEffectPickHandler((current, fits) => open({playing: current, fits}));
    setRuleImportHandler(() => open('rule'));
    setCameraRuleImportHandler(() => open('cameraRule'));
    setActorImportHandler(() => open('actor'));
    setScreenImportHandler(() => open('screen'));
    setStyleImportHandler(() => open('style'));
    setActorEnhanceHandler((target: EnhanceTarget) =>
      open({enhancing: target}),
    );
    setSoundImportHandler(() => open('sound'));
    setAppearanceImportHandler(kind => open(kind));
    setStockBackgroundHandler(async id => {
      const chosen = stockBackground(id);
      if (!chosen) {
        return undefined;
      }
      const dataUrl = await fetchStockBackground(chosen);
      const {source, value} = importStockBackground(
        sourcesRef.current.source,
        chosen,
        dataUrl,
      );
      updateSourcesRef.current({...sourcesRef.current, source});
      refreshFor(source);
      return value;
    });
    // Cleared on unmount so nothing can open a dialog that is no longer here.
    return () => {
      setEffectImportHandler(null);
      setEffectPickHandler(null);
      setPlayEffectPickHandler(null);
      setRuleImportHandler(null);
      setCameraRuleImportHandler(null);
      setActorImportHandler(null);
      setScreenImportHandler(null);
      setStyleImportHandler(null);
      setActorEnhanceHandler(null);
      setSoundImportHandler(null);
      setAppearanceImportHandler(null);
      setStockBackgroundHandler(null);
    };
  }, [open]);

  /**
   * Write the file, refresh every registry, and hand back the value.
   *
   * The order is the whole of it: the file has to be in the project BEFORE the
   * field takes its value, because the dropdown rebuilds from the registry and
   * a value with no matching option is dropped by Blockly.
   */
  const took = useCallback(
    (source: MultiFileSource, value: string) => {
      updateSources({...sourcesRef.current, source});
      refreshFor(source);
      finish(value);
    },
    [updateSources, finish],
  );

  /**
   * The same, for a change that REWRITES files rather than adding one.
   *
   * `replaceSources` and not `updateSources`, which is the difference between
   * the two (SourcesContext): an import writes a file nothing is showing, and
   * an editor has nothing to re-read. An enhancement rewrites an actor whose
   * workspace may be open — and an editor showing the old one goes on showing
   * it, then writes that stale workspace back over the change on the next
   * keystroke. Bumping the epoch is how an open editor finds out, and it is
   * what the AI tutor's edits already use for the same reason.
   */
  const changed = useCallback(
    (source: MultiFileSource, value: string) => {
      replaceSources({...sourcesRef.current, source});
      refreshFor(source);
      finish(value);
    },
    [replaceSources, finish],
  );

  // The two shelves whose bytes are SERVED rather than bundled (BACKGROUNDS.md
  // §7, specs/SOUND.md): choosing one is a fetch before it is an edit, so the
  // dialog stays open and says so. One that vanished and then failed would
  // leave the learner with nothing to look at and nothing to try again.
  const [fetching, setFetching] = useState(false);
  const [failure, setFailure] = useState<string | undefined>();

  const fetched = useCallback(
    async (
      get: () => Promise<string>,
      write: (dataUrl: string) => {source: MultiFileSource; value: string},
    ): Promise<void> => {
      setFailure(undefined);
      setFetching(true);
      let dataUrl: string;
      try {
        dataUrl = await get();
      } catch (error) {
        setFetching(false);
        setFailure(error instanceof Error ? error.message : String(error));
        return;
      }
      setFetching(false);
      const {source, value} = write(dataUrl);
      took(source, value);
    },
    [took],
  );

  // A new effect made from the picker, waited for: the field takes it once the
  // file is in the project and the registries know it, since a dropdown drops
  // a value it has no option for.
  const [made, setMade] = useState<string | null>(null);
  useEffect(() => {
    const source = currentSources.source;
    if (made && fileIdAt(source, `${made}.effect`)) {
      setMade(null);
      refreshFor(source);
      finish(made);
      void requestFileAct({act: 'open', path: `${made}.effect`});
    }
  }, [made, currentSources, finish]);

  const cancel = useCallback(() => {
    setFailure(undefined);
    finish(undefined);
  }, [finish]);

  // THE RULES PANEL: what a world holds. Not a shelf — it chooses no value,
  // and resolves with nothing when it closes, so that the block that opened
  // it can count again (`blockly/rulesConfig`).
  const [rules, setRules] = useState<RulesConfigRequest | null>(null);
  const resolveRules = useRef<(() => void) | null>(null);
  useEffect(() => {
    setRulesConfigHandler(
      request =>
        new Promise<void>(settle => {
          resolveRules.current = settle;
          setRules(request);
        }),
    );
    return () => setRulesConfigHandler(null);
  }, []);
  const finishRules = useCallback(() => {
    setRules(null);
    resolveRules.current?.();
    resolveRules.current = null;
  }, []);
  /**
   * Delete a rule's file, which is how a world stops having that mechanic.
   *
   * The registries are refreshed in the same breath as the write, exactly as
   * an import does: every dropdown is built from them, and a `use trait`
   * still offering a deleted rule's traits would be offering something
   * nothing can provide.
   */
  const removeHeld = useCallback(
    (rule: HeldRule) => {
      const sources = sourcesRef.current;
      const source = removeRule(sources.source, rule);
      updateSources({...sources, source});
      refreshFor(source);
    },
    [updateSources],
  );

  return (
    <>
      {rules && (
        <RulesInPlayDialog
          source={sourcesRef.current.source}
          editable={rules.editable}
          onAdd={async () => {
            // Hand over to the shelf and come back — one dialog on screen
            // at a time. The panel's promise stays unresolved across the
            // handover, so whatever opened it counts once, at the end of the
            // whole errand.
            const held = rules;
            setRules(null);
            await open('rule');
            setRules(held);
          }}
          onRemove={removeHeld}
          // The rest are the file menus' acts (`files/fileActs`). One dialog
          // on screen at a time: the panel goes while one asks its question.
          // Opening a rule, or making one, ends the errand on that rule's
          // file; a rename comes back to the panel.
          onOpen={rule => {
            finishRules();
            void requestFileAct({act: 'open', fileId: rule.fileId});
          }}
          onRename={async rule => {
            const held = rules;
            setRules(null);
            await requestFileAct({act: 'rename', fileId: rule.fileId});
            setRules(held);
          }}
          onClone={rule => {
            finishRules();
            void requestFileAct({act: 'clone', fileId: rule.fileId});
          }}
          onNew={() => {
            finishRules();
            void requestFileAct({act: 'make', folder: 'rules'});
          }}
          onClose={finishRules}
        />
      )}
      {shelf !== null && typeof shelf === 'object' && 'picking' in shelf && (
        <EffectPicker
          title="Add Effect"
          currentId={
            shelf.picking
              ? fileIdAt(sourcesRef.current.source, `${shelf.picking}.effect`)
              : undefined
          }
          onPick={finish}
          onImported={finish}
          onNew={() => {
            setShelf(null);
            void requestFileAct({
              act: 'make',
              folder: 'effects',
              open: false,
              answer: 'name',
            }).then(name =>
              name
                ? setMade(`effects/${name.replace(/\.effect$/, '')}`)
                : finish(undefined),
            );
          }}
          onClose={cancel}
          isReadOnly={false}
        />
      )}
      {shelf !== null && typeof shelf === 'object' && 'playing' in shelf && (
        <ImportEffectDialog
          title="Choose an effect"
          description="Point at one to see it play."
          primaryLabel="Choose"
          plain
          effects={oneShotsFor(shelf.fits)}
          currentId={shelf.playing}
          locked={lockedOneShots()}
          onImport={(effect: StockEffect) => finish(effect.id)}
          onCancel={cancel}
        />
      )}
      {shelf === 'effect' && (
        <ImportEffectDialog
          onImport={(effect: StockEffect) => {
            const {source, path} = importStockEffect(
              sourcesRef.current.source,
              effect,
            );
            took(source, path);
          }}
          onCancel={cancel}
        />
      )}
      {shelf === 'rule' && (
        <ImportRuleDialog
          // What fits the file the block is in (`PurposeFilter`).
          purpose={purposeHere(sourcesRef.current.source)}
          onImport={(rule: StockRule) => {
            // The value is the rule's NAME — a rule field says which rule,
            // never which file (`useRuleOptions`).
            const {source, name} = importStockRule(
              sourcesRef.current.source,
              rule,
            );
            took(source, name);
          }}
          onCancel={cancel}
        />
      )}
      {shelf === 'cameraRule' && (
        <ImportRuleDialog
          subject="camera"
          onImport={(rule: StockRule) => {
            // The rule's NAME, which the camera inspector that asked finds
            // the rule's camera trait by, to tick it (`CameraInspector`).
            const {source, name} = importStockRule(
              sourcesRef.current.source,
              rule,
            );
            took(source, name);
          }}
          onCancel={cancel}
        />
      )}
      {shelf !== null && typeof shelf === 'object' && 'enhancing' in shelf && (
        // Not an import: this one EDITS the actor it was given, so the source
        // goes in as well as out — the dialog reads it to say what that actor
        // already has (`actors/enhance`).
        <EnhanceActorDialog
          source={sourcesRef.current.source}
          target={shelf.enhancing}
          onEnhance={(enhanced: MultiFileSource) =>
            // The actor's path back, so a caller waiting on this knows what
            // changed; nothing asks yet, and the seam hands back a string.
            changed(enhanced, shelf.enhancing.path)
          }
          onCancel={cancel}
        />
      )}
      {shelf === 'actor' && (
        <ImportActorDialog
          purpose={purposeHere(sourcesRef.current.source)}
          onImport={(actor: StockActor) => {
            // …and here the file's id, which an actor dropdown stores
            // (`actorFieldOptions`).
            const {source, ref} = importStockActor(
              sourcesRef.current.source,
              actor,
            );
            took(source, ref);
          }}
          onCancel={cancel}
        />
      )}
      {shelf === 'screen' && (
        <ImportScreenDialog
          onImport={(scene: StockScene) => {
            // The SCREEN's id, which is what `show screen` stores.
            const {source, ref} = importStockScene(
              sourcesRef.current.source,
              scene,
            );
            took(source, ref);
          }}
          onCancel={cancel}
        />
      )}
      {shelf === 'style' && (
        <ImportStyleDialog
          onImport={(style: StockStyle) => {
            // The THEME's path, which is what a theme menu stores.
            const {source, path} = importStockStyle(
              sourcesRef.current.source,
              style,
            );
            took(source, path);
          }}
          onCancel={cancel}
        />
      )}
      {shelf === 'background' && (
        <BackgroundLibraryDialog
          busy={fetching}
          error={failure}
          onImport={(chosen: StockBackground) =>
            fetched(
              () => fetchStockBackground(chosen),
              dataUrl =>
                importStockBackground(
                  sourcesRef.current.source,
                  chosen,
                  dataUrl,
                ),
            )
          }
          onCancel={cancel}
        />
      )}
      {shelf === 'sound' && (
        <SoundLibraryDialog
          busy={fetching}
          error={failure}
          own={ownSounds(sourcesRef.current.source)}
          // One of the project's own is the answer as it is, with nothing
          // to fetch or write.
          onUseOwn={name => finish(name)}
          // The rest are the file menus' acts (`files/fileActs`), asked
          // once the shelf has gone: one dialog on screen at a time.
          onUpload={() => {
            cancel();
            void requestFileAct({act: 'upload', folder: SOUNDS_FOLDER});
          }}
          onRename={fileId => {
            cancel();
            void requestFileAct({act: 'rename', fileId});
          }}
          onDelete={fileId => {
            cancel();
            void requestFileAct({act: 'delete', fileId});
          }}
          onImport={(chosen: StockSound) =>
            fetched(
              () => fetchStockSound(chosen),
              dataUrl =>
                importStockSound(sourcesRef.current.source, chosen, dataUrl),
            )
          }
          onCancel={cancel}
        />
      )}
      {(shelf === 'sprite' || shelf === 'animation') && (
        <ImportAppearanceDialog
          kind={shelf}
          onImport={(chosen: StockSprite | StockAnimation) => {
            const {source, value} =
              'dataUrl' in chosen
                ? importStockSprite(sourcesRef.current.source, chosen)
                : importStockAnimation(sourcesRef.current.source, chosen);
            took(source, value);
          }}
          onCancel={cancel}
        />
      )}
    </>
  );
};
