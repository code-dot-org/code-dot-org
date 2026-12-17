// The Actor Creator: where a new actor starts, what it can do, how it looks.
//
// Step one is one grid: the project's own actors to copy, led by a blank one,
// then the library's. Step two puts the actor on the left, under its name and
// picture, and what it could do on the right; a press moves a row across
// (`AbilityPicker`). Step three is the picture (`LookStep`). Every step is a
// pure transform held in this component's state: the actor, a built or edited
// picture, and any other actor an answer touches are written only at Create,
// so Cancel at any step leaves the project as it was.
//
// One component for both labs. The simple lab's rows are its sentences,
// sorted by the kind of game; the full lab's are the enhancement shelf
// (`abilityRows`).

import {Button as MuiButton, Typography} from '@mui/material';
import {useMemo, useRef, useState} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import TextField from '@code-dot-org/component-library/textField';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {characterAnimations} from '../../appearance/fromWords/characterAnimations';
import type {BuildKind} from '../../appearance/fromWords/sentences';
import type {GeneratedPicture} from '../../appearance/generatedPicture';
import {KEEP_FAILED} from '../../appearance/pictureKeep';
import type {StockAnimation} from '../../appearance/stock';
import type {GameKind} from '../../gameKind';
import {useMaybeProgression} from '../../progression/progressionContext';
import {stockReferencedIn} from '../../rules/ruleReference';
import {useStock} from '../../rules/stock/useStock';
import type {PaletteTab} from '../actorPurpose';
import {withheldBecause} from '../enhance/EnhancementChecklist';
import type {EnhanceTarget} from '../enhance/enhancements';
import {usePurposeFilter} from '../PurposeFilter';
import type {StockPicture} from '../stock/picture';

import {AbilityPicker} from './AbilityPicker';
import {
  enhancementRows,
  foldAbilities,
  NO_EDITS,
  starterRows,
  withAdded,
  withTaken,
  withTold,
  type AbilityEdits,
  type AbilityRow,
} from './abilityRows';
import styles from './actorCreator.module.css';
import type {ActorLook} from './actorLook';
import {
  LookStep,
  Picture,
  type LibraryPicture,
  type LookMode,
  type LookPicture,
} from './LookStep';

export type {LibraryPicture} from './LookStep';

/** A kept picture as a look: a still, or a built character's animations. */
const lookOfKept = (file: string, picture: GeneratedPicture): ActorLook =>
  picture.cell
    ? {
        kind: 'sprite',
        value: file,
        animations: characterAnimations(file, picture.cell),
      }
    : {kind: 'sprite', value: file};

/** Where a new actor comes from. */
export type OriginKind = 'new' | 'copy' | 'template';

/** One actor the project already has, offered to be copied. */
export interface CopyableActor {
  /** The file to clone. */
  fileId: string;
  name: string;
  /** A picture to draw it by, where the registries have one. */
  picture?: string;
  /** What it already looks like. */
  look?: ActorLook;
}

/** One actor the library offers to start from. */
export interface ActorTemplate {
  /** Its stock id, which is what an import is asked for by. */
  id: string;
  name: string;
  description: string;
  /** A picture to draw it by: its first sprite, where it has one. */
  picture?: StockPicture;
  /** …and the same, read off the workspace the import copies. */
  look?: ActorLook;
}

/** One animation from the library: chosen, it is the actor's Main. */
export interface PickableAnimation {
  /** The library's id (`appearance/stock`). */
  id: string;
  name: string;
  animation: StockAnimation;
}

/** What the wizard comes to. */
export interface ActorDraft {
  origin: OriginKind;
  /** The file to clone, for `copy`; the stock id, for `template`. */
  source?: string;
  name: string;
  /** What it is drawn as, or nothing to leave it as it came. */
  look?: ActorLook;
  /** A library picture the look names, to be copied in with the actor. */
  stockSprite?: string;
  /** What it is for, when the wizard was asked from a palette tab. */
  purpose?: PaletteTab;
}

export interface ActorCreatorProps {
  actors: readonly CopyableActor[];
  templates: readonly ActorTemplate[];
  /** The project's pictures, by file name — what a `set sprite` row stores. */
  sprites: readonly string[];
  /** Those pictures decoded, which is what a canvas can draw. */
  images: Record<string, HTMLImageElement>;
  /** The library's animations, which the tiles play. */
  animations: readonly PickableAnimation[];
  /** The library's pictures the project does not have yet. */
  library?: readonly LibraryPicture[];
  /** Keep a picture: write it into the project and answer its file name. */
  onKeep?: (picture: GeneratedPicture) => Promise<string | undefined>;
  /** Whether a name may be used: the complaint, or nothing when it is fine. */
  nameProblem?: (name: string) => string | undefined;
  /** The project with this actor in it, and where it landed, unwritten. */
  build: (draft: ActorDraft) => BuiltActor | undefined;
  /** Write it, and answer whether that worked. */
  onCreate: (source: MultiFileSource) => Promise<boolean> | boolean;
  onCancel: () => void;
  /** A game's or an interface's, from the palette's tab. */
  purpose?: PaletteTab;
  /** The simple lab, and the kind of game it is making, if it says. */
  starter?: {kind?: GameKind};
}

/** What `build` answers: a project with the actor in it, and its path. */
export interface BuiltActor {
  source: MultiFileSource;
  path: string;
}

const STEPS = [
  {id: 'origin', title: 'Start from'},
  {id: 'abilities', title: 'What can it do?'},
  {id: 'look', title: 'How does it look?'},
] as const;

/** How wide a picture tile is drawn. */
const TILE = 56;
/** How wide the picture beside the name is drawn. */
const SMALL = 96;

/** A 32-pixel square of nothing, for drawing an actor that has no picture. */
const BLANK_PICTURE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAGklEQVR42u3BAQEAAACCIP+vbkhAAQAAAO8GECAAAcm1w7EAAAAASUVORK5CYII=';

/** A file stem for a picture of `name`: "Hero 2" keeps as `hero-2`. */
const pictureStem = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'picture';

export const ActorCreator = ({
  actors,
  templates,
  sprites,
  images,
  animations,
  library = [],
  onKeep,
  nameProblem,
  build,
  onCreate,
  onCancel,
  purpose,
  starter,
}: ActorCreatorProps) => {
  const simple = starter !== undefined;
  const steps = useMemo(
    () =>
      purpose === 'interface'
        ? STEPS.filter(step => step.id !== 'look')
        : STEPS,
    [purpose],
  );
  const [at, setAt] = useState(0);
  const [origin, setOrigin] = useState<OriginKind>();
  const [source, setSource] = useState<string>();
  const [name, setName] = useState('');
  const [edits, setEdits] = useState<AbilityEdits>(NO_EDITS);
  const [lookMode, setLookMode] = useState<LookMode>('home');
  /** A picture chosen from the grid, and the library one it is, if it is. */
  const [look, setLook] = useState<ActorLook>();
  const [fromLibrary, setFromLibrary] = useState<LibraryPicture>();
  /** A built or edited picture, kept only at Create. */
  const [pending, setPending] = useState<GeneratedPicture>();
  /** What the builder or the editor shows, until it is used. */
  const [candidate, setCandidate] = useState<GeneratedPicture>();
  const [edited, setEdited] = useState<string>();
  const [buildKind, setBuildKind] = useState<BuildKind>('character');
  const [busy, setBusy] = useState(false);
  const [keepFailed, setKeepFailed] = useState(false);

  const {shows} = usePurposeFilter(purpose);
  const progression = useMaybeProgression();

  const step = steps[at].id;
  const last = at === steps.length - 1;

  const template = templates.find(one => one.id === source);
  const copied = actors.find(one => one.fileId === source);

  /** A name not yet taken: the thing's own, or it with a number after. */
  const suggested = useMemo(() => {
    const base =
      origin === 'template'
        ? (template?.name ?? '')
        : origin === 'copy'
          ? (copied?.name ?? '')
          : 'Actor';
    if (!base || !nameProblem?.(base)) {
      return base;
    }
    for (let n = 2; n < 100; n++) {
      if (!nameProblem(`${base} ${n}`)) {
        return `${base} ${n}`;
      }
    }
    return base;
  }, [origin, template, copied, nameProblem]);

  const chosenName = name.trim() || suggested;
  const problem = chosenName ? nameProblem?.(chosenName) : 'Enter a name.';

  /** The actor as it came, unedited, under a name that may be used. */
  const base = useMemo(
    () =>
      origin
        ? build({
            origin,
            source,
            name: problem ? suggested : chosenName,
            purpose,
          })
        : undefined,
    [origin, source, chosenName, suggested, problem, purpose, build],
  );

  const target: EnhanceTarget | undefined = base && {
    kind: 'actor',
    path: base.path,
    name: chosenName,
  };

  /** The actor with the edits made, which the rows read. */
  const now = useMemo(
    () =>
      base && target
        ? foldAbilities(base.source, target, edits, simple)
        : undefined,
    // `target` is rebuilt each render from `base` and the name.
    [base, chosenName, edits, simple],
  );
  // An added ability may name a rule not yet fetched; the rows wait for it.
  const loaded = useStock(
    useMemo(
      () => (now ? stockReferencedIn(Object.values(now.files)) : []),
      [now],
    ),
  );
  const lastRows = useRef<AbilityRow[]>([]);
  const rows = useMemo(() => {
    if (!now || !target) {
      return [];
    }
    if (!loaded) {
      return lastRows.current;
    }
    return simple
      ? starterRows(now, target, starter?.kind)
      : enhancementRows(now, target, {
          shows,
          withheld: one => withheldBecause(progression, now, target, one),
        });
    // `target` and `shows` are rebuilt each render from what is listed here.
  }, [now, loaded, simple, starter?.kind, progression, purpose]);
  lastRows.current = rows;

  /** What it looks like now: the newest answer, else what it came with. */
  const showing: LookPicture | undefined = useMemo(() => {
    if (pending) {
      return {
        kind: 'url',
        picture: pending.cell
          ? {
              url: pending.dataUrl,
              cell: {width: pending.cell, height: pending.cell, inset: 0},
            }
          : {url: pending.dataUrl},
      };
    }
    const from = look ?? template?.look ?? copied?.look;
    if (from?.kind === 'animation') {
      const one = animations.find(each => each.id === from.value);
      if (one) {
        return {kind: 'animation', animation: one.animation};
      }
    }
    if (look?.kind === 'sprite') {
      if (fromLibrary) {
        return {kind: 'url', picture: {url: fromLibrary.url}};
      }
      const image = images[look.value];
      return image ? {kind: 'image', image} : undefined;
    }
    if (template?.picture) {
      return {kind: 'url', picture: template.picture};
    }
    if (copied?.picture) {
      return {kind: 'url', picture: {url: copied.picture}};
    }
    if (copied?.look?.kind === 'sprite' && images[copied.look.value]) {
      return {kind: 'image', image: images[copied.look.value]};
    }
    return undefined;
  }, [pending, look, fromLibrary, template, copied, animations, images]);

  /** The still the editor opens on; a blank square where there is none. */
  const editable = useMemo(() => {
    if (!showing) {
      return BLANK_PICTURE;
    }
    if (showing.kind === 'animation') {
      return undefined;
    }
    if (showing.kind === 'image') {
      return showing.image.src;
    }
    return showing.picture.cell && !pending ? undefined : showing.picture.url;
  }, [showing, pending]);

  const chooseOrigin = (kind: OriginKind, value?: string) => {
    setOrigin(kind);
    setSource(value);
    setName('');
    setEdits(NO_EDITS);
    setLook(undefined);
    setFromLibrary(undefined);
    setPending(undefined);
    setLookMode('home');
    setAt(1);
  };

  /** Keep what was built or edited, make the actor, give it its abilities. */
  const finish = async () => {
    if (!origin || problem || busy) {
      return;
    }
    let keeping = look;
    if (pending) {
      setBusy(true);
      setKeepFailed(false);
      const file = await onKeep?.(pending);
      setBusy(false);
      if (!file) {
        setKeepFailed(true);
        return;
      }
      keeping = lookOfKept(file, pending);
    }
    const made = build({
      origin,
      source,
      name: chosenName,
      look: keeping,
      ...(fromLibrary && !pending ? {stockSprite: fromLibrary.id} : {}),
      purpose,
    });
    if (!made) {
      return;
    }
    const written = foldAbilities(
      made.source,
      {kind: 'actor', path: made.path, name: chosenName},
      edits,
      simple,
    );
    setBusy(true);
    const done = await onCreate(written);
    setBusy(false);
    if (done) {
      onCancel();
    }
  };

  const primary = (() => {
    if (step === 'origin') {
      return {
        children: 'Next',
        disabled: !origin,
        onClick: () => setAt(1),
      };
    }
    if (step === 'look' && lookMode === 'build') {
      return {
        children: 'Use this picture',
        disabled: !candidate,
        onClick: () => {
          setPending(candidate);
          setLook(undefined);
          setFromLibrary(undefined);
          setCandidate(undefined);
          setLookMode('home');
        },
      };
    }
    if (step === 'look' && lookMode === 'edit') {
      return {
        children: 'Done',
        disabled: false,
        onClick: () => {
          if (edited) {
            setPending({
              name: pending?.name ?? pictureStem(chosenName),
              dataUrl: edited,
              mediaType: 'image/png',
              ...(pending?.cell ? {cell: pending.cell} : {}),
            });
            setLook(undefined);
            setFromLibrary(undefined);
          }
          setEdited(undefined);
          setLookMode('home');
        },
      };
    }
    if (!last) {
      return {
        children: 'Next',
        disabled: !base || problem !== undefined,
        onClick: () => setAt(step => step + 1),
      };
    }
    return {
      children: busy ? 'Making…' : 'Create',
      disabled: !base || problem !== undefined || busy,
      onClick: () => void finish(),
    };
  })();

  const secondary =
    at === 0
      ? {children: 'Cancel', onClick: onCancel}
      : step === 'look' && lookMode !== 'home'
        ? {
            children: 'Back',
            onClick: () => {
              setCandidate(undefined);
              setEdited(undefined);
              setLookMode('home');
            },
          }
        : {children: 'Back', onClick: () => setAt(step => step - 1)};

  const originTile = (
    key: string,
    label: string,
    picked: boolean,
    onClick: () => void,
    picture?: LookPicture,
    icon?: string,
  ) => (
    <li key={key}>
      <MuiButton
        variant={picked ? 'contained' : 'outlined'}
        color="secondary"
        className={styles.choice}
        aria-pressed={picked}
        aria-label={label}
        title={label}
        onClick={onClick}
      >
        <span className={styles.picture}>
          {picture ? (
            <Picture picture={picture} size={TILE} />
          ) : icon ? (
            <FontAwesomeV6Icon iconName={icon} iconStyle="solid" />
          ) : (
            <span className={styles.initial} aria-hidden="true">
              {label.trim().charAt(0).toUpperCase()}
            </span>
          )}
        </span>
        <Typography
          component="span"
          variant="body4"
          color="inherit"
          className={styles.choiceName}
        >
          {label}
        </Typography>
      </MuiButton>
    </li>
  );

  return (
    <Dialog
      role="dialog"
      title="New actor"
      description="A few questions, and you can change every answer afterwards."
      onClose={onCancel}
      closeLabel="Close"
      primaryButtonProps={primary}
      secondaryButtonProps={secondary}
      customContent={
        <div className={styles.body}>
          <div className={styles.heading}>
            <Typography variant="body4" className={styles.progress}>
              {`Step ${at + 1} of ${steps.length} — ${steps[at].title}`}
            </Typography>
            {step === 'abilities' && !last && (
              <MuiButton
                variant="text"
                color="secondary"
                size="small"
                className={styles.now}
                disabled={!base || problem !== undefined || busy}
                onClick={() => void finish()}
              >
                <Typography component="span" variant="body4" color="inherit">
                  Create it now
                </Typography>
              </MuiButton>
            )}
          </div>

          {step === 'origin' && (
            <div className={styles.chooser}>
              <section className={styles.chooserGroup}>
                <Typography variant="overline1" component="h3">
                  Copy one of your own
                </Typography>
                <ul
                  className={styles.choices}
                  aria-label="Copy one of your own"
                >
                  {originTile(
                    'new',
                    'Blank',
                    origin === 'new',
                    () => chooseOrigin('new'),
                    undefined,
                    'square-dashed',
                  )}
                  {actors.map(one =>
                    originTile(
                      `copy:${one.fileId}`,
                      one.name,
                      origin === 'copy' && source === one.fileId,
                      () => chooseOrigin('copy', one.fileId),
                      one.picture
                        ? {kind: 'url', picture: {url: one.picture}}
                        : one.look?.kind === 'sprite' && images[one.look.value]
                          ? {kind: 'image', image: images[one.look.value]}
                          : undefined,
                    ),
                  )}
                </ul>
              </section>
              {templates.length > 0 && (
                <section className={styles.chooserGroup}>
                  <Typography variant="overline1" component="h3">
                    Use one from our library
                  </Typography>
                  <ul
                    className={styles.choices}
                    aria-label="Use one from our library"
                  >
                    {templates.map(one =>
                      originTile(
                        `template:${one.id}`,
                        one.name,
                        origin === 'template' && source === one.id,
                        () => chooseOrigin('template', one.id),
                        one.picture
                          ? {kind: 'url', picture: one.picture}
                          : undefined,
                      ),
                    )}
                  </ul>
                </section>
              )}
            </div>
          )}

          {step === 'abilities' && base && target && (
            <AbilityPicker
              rows={rows}
              onAdd={row => setEdits(was => withAdded(was, row))}
              onTake={row => setEdits(was => withTaken(was, row))}
              onTell={(row, answer) =>
                setEdits(was => withTold(was, row, answer))
              }
              aside={
                <div className={styles.who}>
                  <TextField
                    name="actorName"
                    label="Name"
                    value={name}
                    placeholder={suggested}
                    errorMessage={problem}
                    className={styles.field}
                    onChange={event => setName(event.target.value)}
                  />
                  <div className={styles.whoPicture}>
                    {showing ? (
                      <Picture picture={showing} size={SMALL} />
                    ) : (
                      <Typography variant="body4" className={styles.progress}>
                        No picture yet
                      </Typography>
                    )}
                  </div>
                </div>
              }
            />
          )}

          {step === 'look' && (
            <LookStep
              mode={lookMode}
              onMode={mode => {
                setCandidate(undefined);
                setEdited(undefined);
                setLookMode(mode);
              }}
              showing={showing}
              showingName={chosenName}
              editable={editable}
              sprites={sprites}
              images={images}
              animations={animations}
              library={library}
              chosen={pending ? undefined : look}
              onChoose={(chosen, one) => {
                setLook(chosen);
                setFromLibrary(one);
                setPending(undefined);
                setLookMode('home');
              }}
              canBuild={onKeep !== undefined}
              buildKind={buildKind}
              onBuildKind={setBuildKind}
              onBuilt={setCandidate}
              onEdited={setEdited}
              keepProblem={keepFailed ? KEEP_FAILED : undefined}
            />
          )}
          {step === 'look' && lookMode === 'home' && keepFailed && (
            <Typography variant="body4" role="alert">
              {KEEP_FAILED}
            </Typography>
          )}
        </div>
      }
    />
  );
};

export default ActorCreator;
