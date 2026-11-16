// The Actor Editor (SIMPLE_INTERFACE.md, "Actor Editor"; specs/ACTOR_EDITOR_PLAN.md,
// step 4): a data-shaped actor's file, shown as what the actor is.
//
// The panel down the left holds the actor's own properties (Self) and the
// traits it takes, each opening to its properties, with Enhance Actor at the
// foot. Beside it is the actor's picture and what it looks like. Its code is
// the other side of the Editor | Code toggle in the header.
//
// THE CODE IS ITS WORKSPACE, AND ONLY THAT. Code shows the file editor over
// the actor's handlers; what it is stays in the panel, and what is saved
// there goes into the file's workspace with the data left as it was.

import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {SortableContext, verticalListSortingStrategy} from '@dnd-kit/sortable';
import {
  Button,
  Divider,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';

import {usePrompts, type CustomEditorProps} from '@code-dot-org/codebridge';
import Accordion from '@code-dot-org/component-library/accordion';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';
import Tabs from '@code-dot-org/component-library/tabs';
import type {MultiFileSource} from '@code-dot-org/core/api';
import {useMaybeLevelProperties, useSources} from '@code-dot-org/lab/contexts';

import {requestAppearanceImport} from '../../appearance/appearanceImport';
import {isBackgroundPath} from '../../appearance/backgroundsFolder';
import {largestCell} from '../../appearance/paintTimeline';
import {projectSheets} from '../../appearance/sheetFile';
import {stockAnimation} from '../../appearance/stock';
import {TimelineThumb} from '../../appearance/TimelineThumb';
import {useProjectImages} from '../../appearance/useProjectImages';
import {BlocklyFileEditor} from '../../blockly/BlocklyFileEditor';
import {WORKSPACE_KEYS} from '../../blockly/documentExtras';
import {projectActorOptions} from '../../blockly/projectModules';
import {JavaScriptButton} from '../../debug/JavaScriptButton';
import {EffectPicker} from '../../effect/EffectPicker';
import {EffectThumb} from '../../effect/EffectThumb';
import {parseEffectDocument} from '../../effect/model/schema';
import type {EffectDocument} from '../../effect/model/types';
import {useEffectPreviews} from '../../effect/useEffectPreviews';
import {DEFAULT_BACKDROP_COLOR} from '../../engine';
import {requestFileAct} from '../../files/fileActs';
import {fileLabel} from '../../files/fileLabel';
import {useScriptStep} from '../../layout/TrailContext';
import {showsRuleSource, type WorldLevelProperties} from '../../levelData';
import {gameModuleOf} from '../../mainWorld';
import {IconAction} from '../../mapEditor/IconAction';
import mapStyles from '../../mapEditor/mapEditor.module.css';
import {useAfterImport} from '../../mapEditor/useAfterImport';
import {StepPageView} from '../../rules/editor/StepPage';
import {
  filePath,
  projectFiles,
  projectImagePaths,
} from '../../runtime/projectFiles';
import {useWorldRuntime} from '../../runtime/WorldRuntimeContext';
import {
  isActorData,
  isAnimated,
  lookOf,
  MAIN_ANIMATION,
  withMainAnimation,
  type ActorData,
  type ActorMember,
  type Block,
} from '../actorData';
import {drawOwn, inheritedDrawing} from '../actorDrawing';
import {purposeOf} from '../actorPurpose';
import {
  ACTOR_PHASES,
  actorStepAt,
  actorStepDocument,
  actorStepId,
  actorStepProblem,
  addActorStep,
  removeActorStep,
  setActorStep,
  withActorStepDocument,
} from '../actorSteps';
import {
  actorTweenAt,
  addActorTween,
  removeActorTween,
  tweenUses,
} from '../actorTweens';
import {requestActorEnhance} from '../enhance/actorEnhance';
import {ActorHeading} from '../switch/ActorHeading';

import styles from './actorEditor.module.css';
import {
  actorTraitChoices,
  addEffect,
  addProperty,
  addAnimation,
  addAnimationFrames,
  addTrait,
  setActsLike,
  setIcon,
  animationNameProblem,
  animationNames,
  effectSettings,
  effectPictures,
  effectValues,
  removeAnimation,
  moveEffect,
  removeEffect,
  moveAnimationKey,
  removeAnimationKey,
  renameAnimation,
  removeTrait,
  setAnimationKey,
  setAnimationLength,
  setAnimationLoop,
  setEffectSetting,
  switchEffect,
  withEffectValues,
  setLook,
  setValue,
  takesValue,
  valueText,
  type TraitChoice,
} from './actorEdits';
import {ActorIconPicker} from './ActorIconPicker';
import {AddFramesDialog} from './AddFramesDialog';
import {AnimationRow} from './AnimationRow';
import {DrawingPage} from './DrawingPage';
import {addMember, newMember, removeMember} from './memberEdits';
import {MemberPage} from './MemberPage';
import {memberReading} from './memberPalette';
import {useAnnouncer} from './MemberParts';
import {actorSlug, memberUses, renameMember} from './memberRename';
import {MembersTab} from './MembersTab';
import {MomentPanel} from './MomentPanel';
import {renameProblem} from './selfProperties';
import {PropertyForm, SelfProperty} from './SelfProperty';
import {SortableEffect} from './SortableEffect';
import {TimelineStrip} from './TimelineStrip';
import {TweenPage} from './TweenPage';
import {ValueField} from './ValueField';

const parse = (contents: string): ActorData | undefined => {
  try {
    const parsed = JSON.parse(contents) as unknown;
    return isActorData(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
};

/** How big the actor's picture is drawn, in CSS pixels: the 12rem box. */
const PREVIEW_SIZE = 192;

/** Looks like's row for a Main that moves, and for the library's door. */
const ANIMATED = 'animated:';
const FROM_LIBRARY = 'library:';

/** The actor's code workspace, as the file editor is handed a file. */
const workspaceOf = (contents: string): string =>
  JSON.stringify(
    parse(contents)?.blocks ?? {blocks: {languageVersion: 0, blocks: []}},
    null,
    2,
  );

/** The file with its code workspace replaced, and its data as it was. */
const withWorkspace = (contents: string, saved: string): string => {
  const data = parse(contents);
  let workspace: Record<string, unknown>;
  try {
    workspace = JSON.parse(saved) as Record<string, unknown>;
  } catch {
    return contents;
  }
  if (!data) {
    return contents;
  }
  const blocks = Object.fromEntries(
    Object.entries(workspace).filter(([key]) => WORKSPACE_KEYS.has(key)),
  );
  return JSON.stringify({...data, blocks}, null, 2);
};

/** An effect file's document, or null for one that cannot be read. */
const effectDocumentOf = (contents: string): EffectDocument | null => {
  try {
    return parseEffectDocument(contents);
  } catch {
    return null;
  }
};

/** The property types a new property of its own can be. */
const capitalize = (text: string) =>
  text ? text[0].toUpperCase() + text.slice(1) : text;

export const ActorEditor = (props: CustomEditorProps) => {
  const {fileId, initialContents, isReadOnly, onChange} = props;
  const {currentSources, replaceSources} = useSources<MultiFileSource>();
  // The project as it is when a page is left, which is after its last render.
  const sources = useRef(currentSources);
  sources.current = currentSources;
  // Whether this level offers a way to the file behind a trait: the same
  // call the `use rule` block's open button answers to (`levelData`).
  const ruleSource = showsRuleSource(
    useMaybeLevelProperties<WorldLevelProperties>(),
  );
  const files = useMemo(
    () => projectFiles(currentSources.source),
    [currentSources],
  );
  const path = filePath(currentSources.source, fileId) ?? '';
  const modulePath = path.replace(/\.actor$/, '');

  // The file as last written here, and as the project holds it: a change
  // from outside (an enhancement, a rename) is taken up, and an echo of a
  // write made here is not a change.
  const [contents, setContents] = useState(initialContents);
  const written = useRef(initialContents);
  useEffect(() => {
    if (initialContents !== written.current) {
      written.current = initialContents;
      setContents(initialContents);
    }
  }, [initialContents]);
  const write = (next: string) => {
    if (next === written.current) {
      return;
    }
    written.current = next;
    setContents(next);
    onChange(next);
  };
  const data = parse(contents);
  const edit = (next: ActorData) => {
    if (data && next !== data) {
      write(JSON.stringify(next, null, 2));
    }
  };
  /** A change made to the data as the file now holds it, not as last drawn. */
  const update = (change: (now: ActorData) => ActorData) => {
    const now = parse(written.current);
    const next = now && change(now);
    if (now && next !== now) {
      write(JSON.stringify(next, null, 2));
    }
  };

  const [script, setScript, onTrail] = useScriptStep(fileId);
  const [tab, setTab] = useState<'traits' | 'effects'>('traits');
  // A record has no look, so it opens on what it adds.
  const [section, setSection] = useState<'look' | 'blocks'>(() =>
    parse(initialContents)?.isData ? 'blocks' : 'look',
  );
  const sectionTabs = `actor-sections-${fileId}`;
  /** The member whose Edit focus goes back to, once its page is left. */
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const openMember = (id: string) => {
    setReturnTo(id);
    setScript({kind: 'member', id});
  };
  /** The member just made, whose page opens on its design. */
  const [fresh, setFresh] = useState<string | null>(null);
  const [enhanceAt, setEnhanceAt] = useState<HTMLElement | null>(null);
  /** The trait last added from the menu, opened once it is drawn. */
  const [justAdded, setJustAdded] = useState<string>();
  const traitList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!justAdded) {
      return;
    }
    const details = [
      ...(traitList.current?.querySelectorAll<HTMLElement>('[data-trait]') ??
        []),
    ]
      .find(label => label.dataset.trait === justAdded)
      ?.closest('details');
    if (details) {
      details.open = true;
      details.scrollIntoView?.({block: 'nearest'});
      setJustAdded(undefined);
    }
  });
  const {promptForName, confirm} = usePrompts();
  const [picking, setPicking] = useState(false);
  // Whether the new property's name and kind are showing (`PropertyForm`).
  const [adding, setAdding] = useState(false);
  // Where focus goes once the Self group has drawn what was just done: the
  // name of a new property, the property added, or Add property again.
  const [selfNext, setSelfNext] = useState<string>();
  // A property row gone from under focus: edited, focus goes to the row
  // under its name now; deleted, or a new one cancelled, to Add property.
  // Waited for until the project has changed, which is the edit arriving.
  const selfGroup = useRef<HTMLElement>(null);
  const [selfFocus, setSelfFocus] = useState<{
    renamedTo?: string;
    on: string;
  }>();
  useEffect(() => {
    if (!selfFocus || selfFocus.on === contents) {
      return;
    }
    const target = selfFocus.renamedTo
      ? selfGroup.current?.querySelector<HTMLElement>(
          `[aria-label="Edit ${CSS.escape(selfFocus.renamedTo)}"]`,
        )
      : selfGroup.current?.querySelector<HTMLElement>('[data-add-property]');
    target?.focus();
    setSelfFocus(undefined);
  }, [selfFocus, contents]);
  useEffect(() => {
    const target =
      selfNext && selfGroup.current?.querySelector<HTMLElement>(selfNext);
    if (target) {
      target.focus();
      setSelfNext(undefined);
    }
  }, [selfNext, contents, adding]);

  const choices = useMemo(() => actorTraitChoices(files), [files]);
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
            document,
            parameters: document?.parameters ?? [],
          };
        }),
    [files],
  );
  // The actor's effects that can be drawn, for the squares on their rows, at
  // the actor's settings. By their paths, rows and text: the data and the
  // project are read afresh each render, and a new list draws every still
  // again.
  const effectsText = (data?.effects ?? [])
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
  const {said: effectSaid, say: sayEffect} = useAnnouncer();
  /** Move an effect to a place in the list, and say where it went. */
  const moveEffectTo = (effect: string, to: number) => {
    if (!data) {
      return;
    }
    const count = (data.effects ?? []).length;
    const name = effectNamed(effect);
    if (to < 0 || to >= count) {
      sayEffect(`${name} is already ${to < 0 ? 'first' : 'last'}.`);
      return;
    }
    edit(moveEffect(data, effect, to));
    sayEffect(`${name} moved to ${to + 1} of ${count}.`);
  };
  const effectSensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 4}}),
  );
  /** The effect whose row is pointed at or focused, which runs. */
  const [runningEffect, setRunningEffect] = useState<string | null>(null);
  const stopEffect = (effect: string) =>
    setRunningEffect(at => (at === effect ? null : at));
  const effectNamed = (effect: string) =>
    effectFiles.find(one => one.path === effect)?.name ??
    effect.split('/').pop() ??
    effect;
  const addEffectAt = (effect: string) => {
    const file = effectFiles.find(one => one.path === effect);
    if (data && file) {
      edit(addEffect(data, effect, file.parameters));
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
  const taken = (data?.traits ?? []).map(
    value =>
      choices.find(choice => choice.value === value) ??
      // A trait no rule in the project offers any more: shown, so it can be
      // taken away, and with nothing to set.
      ({
        value,
        name: value.split('#').pop() ?? value,
        rule: '',
        properties: [],
      } as TraitChoice),
  );
  const untaken = choices.filter(
    choice => !(data?.traits ?? []).includes(choice.value),
  );

  // The actor's picture, as the sandbox draws it, asked again whenever the
  // file changes.
  const {getActorInfo, hasCompiled} = useWorldRuntime();
  // A fresh closure each render; held so asking again follows the file alone.
  const infoFn = useRef(getActorInfo);
  infoFn.current = getActorInfo;
  const [picture, setPicture] = useState<string>();
  const worldPath = gameModuleOf(files) ?? '';
  useEffect(() => {
    if (!hasCompiled || !modulePath || !worldPath) {
      return undefined;
    }
    let alive = true;
    void infoFn.current([modulePath], worldPath).then(info => {
      if (alive) {
        setPicture(info.thumbnails[modulePath]);
      }
    });
    return () => {
      alive = false;
    };
  }, [contents, hasCompiled, modulePath, worldPath]);

  /**
   * What it can look like: the project's pictures that are not backdrops;
   * its own Main animation, when Main moves; and an animation from the
   * library, which becomes its Main (specs/ANIMATION_PLAN.md). And what it
   * looks like now, whatever that is, so the field never says otherwise.
   */
  // Main's picture, or the flipbook it plays (`actorData.lookOf`).
  const look = useMemo(() => {
    const held = parse(contents);
    return held ? lookOf(held) : undefined;
  }, [contents]);
  const animated = useMemo(() => {
    const held = parse(contents);
    return held ? isAnimated(held) : false;
  }, [contents]);
  const pictureNames = useMemo(
    () =>
      projectImagePaths(currentSources.source)
        .filter(one => !isBackgroundPath(one))
        .map(one => one.split('/').pop()!)
        .sort(),
    [currentSources],
  );
  // An effect's picture may be any of them, a background's pattern too: the
  // game loads both under their file names.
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
  /** The drawing it draws with when it has none of its own, and whose it is. */
  const inherited = useMemo(
    () => inheritedDrawing(files, modulePath),
    [files, modulePath],
  );
  const lookValue = animated ? ANIMATED : look ? `sprite:${look.sprite}` : '';
  const looks = useMemo(() => {
    const items = [
      {value: '', text: '(a drawing)'},
      ...pictureNames.map(sprite => ({
        value: `sprite:${sprite}`,
        text: sprite,
      })),
      ...(animated ? [{value: ANIMATED, text: '(its own animation)'}] : []),
      {value: FROM_LIBRARY, text: '(an animation from the library…)'},
    ];
    return items.some(item => item.value === lookValue)
      ? items
      : [...items, {value: lookValue, text: lookValue.replace(/^[a-z]+:/, '')}];
  }, [pictureNames, animated, lookValue]);
  // An animation from the library is its Main: taken once its pictures are
  // in the project, which is the render that has them (`useAfterImport`).
  const libraryAnimation = useRef('');
  const mainThen = useAfterImport(pictureNames, () => {
    const stock = stockAnimation(libraryAnimation.current);
    if (data && stock) {
      edit(withMainAnimation(data, stock.timeline));
    }
  });
  const fromLibrary = () =>
    mainThen(
      () =>
        requestAppearanceImport('animation').then(id => {
          const stock = id ? stockAnimation(id) : undefined;
          libraryAnimation.current = stock?.id ?? '';
          return stock?.sprites[0] ? `${stock.sprites[0]}.png` : undefined;
        }),
      undefined,
    );

  /**
   * The file behind what it looks like: the picture it shows, or its Main
   * shows first, by its name among the actors' pictures. None for an actor
   * drawn by its code, or one naming what the project lacks.
   */
  const lookFile = useMemo(() => {
    if (!look) {
      return undefined;
    }
    const source = currentSources.source;
    return Object.values(source.files).find(
      file =>
        file.name === look.sprite &&
        !isBackgroundPath(filePath(source, file.id) ?? ''),
    );
  }, [look, currentSources]);
  const [lookAt, setLookAt] = useState<HTMLElement | null>(null);
  // A picture made or drawn here is what the actor then looks like: taken in
  // the render whose project has the file, as an import is
  // (`useAfterImport`), and then, for one made to be drawn on, opened — a
  // step on the trail, the actor the crumb before it.
  const lookThen = useAfterImport<{open: boolean}>(
    Object.keys(currentSources.source.files),
    (madeId, {open}) => {
      const made = currentSources.source.files[madeId];
      if (!data || !made) {
        return;
      }
      edit(setLook(data, {sprite: made.name}));
      if (open) {
        // Opened on the file menus' next render, which has this save in it
        // (`fileActs`, `open`).
        void requestFileAct({act: 'open', fileId: madeId});
      }
    },
  );
  // ── Its animations (specs/ANIMATION_PLAN.md, step 5) ──
  const names = useMemo(() => {
    const held = parse(contents);
    return held ? animationNames(held) : [];
  }, [contents]);
  // The one chosen, kept to one it has: Main, else the first.
  const [chosen, setChosen] = useState<string>();
  const selected = chosen && names.includes(chosen) ? chosen : names[0];
  const projectImages = useProjectImages(currentSources.source);
  const imageFor = useCallback(
    (file: string) => projectImages[file],
    [projectImages],
  );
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
  // Effects shown on this actor, not on each one's own sample.
  const effectPreviews = useEffectPreviews(
    effectDocuments,
    effectPaths,
    picture,
    effectPictureImages,
  );
  const chosenTimeline = selected
    ? parse(contents)?.animations?.[selected]
    : undefined;
  // One that only moves or fades is painted on Main's pictures, which is
  // what the game shows it on: an animation with no picture track leaves the
  // picture as the actor has it (`core/keyframes.valueAt`).
  const mainPictures =
    parse(contents)?.animations?.[MAIN_ANIMATION]?.tracks.sprite;
  const shownTimeline =
    chosenTimeline && !chosenTimeline.tracks.sprite && mainPictures
      ? {
          ...chosenTimeline,
          tracks: {sprite: mainPictures, ...chosenTimeline.tracks},
        }
      : chosenTimeline;
  const shown =
    shownTimeline &&
    largestCell(shownTimeline, imageFor).width > 0 &&
    (shownTimeline.tracks.sprite?.length ?? 0) > 0
      ? shownTimeline
      : undefined;
  // Where the playhead is, in seconds; back to the start for another one.
  const [time, setTime] = useState(0);
  // Adding frames from a sheet: the dialog, and the sheets it offers.
  const [addingFrames, setAddingFrames] = useState(false);
  const sheets = useMemo(() => projectSheets(files), [files]);
  const [selectedKey, setSelectedKey] = useState<
    {property: string; at: number} | undefined
  >();
  useEffect(() => {
    setTime(0);
    setSelectedKey(undefined);
  }, [selected]);
  const newAnimation = async () => {
    if (!data) {
      return;
    }
    const name = await promptForName({
      title: 'New animation',
      placeholder: 'Walk',
      validateInput: value => animationNameProblem(data, value),
    });
    if (name) {
      edit(addAnimation(data, name));
      setChosen(name.trim());
    }
  };
  const renameOne = async (was: string) => {
    if (!data) {
      return;
    }
    const name = await promptForName({
      title: `Rename ${was}`,
      value: was,
      validateInput: value => animationNameProblem(data, value, was),
    });
    if (name && name.trim() !== was) {
      edit(renameAnimation(data, was, name));
      setChosen(name.trim());
    }
  };
  /** A member gone, once its uses are said; focus to whatever took its row. */
  const deleteOne = async (member: ActorMember): Promise<boolean> => {
    if (!data) {
      return false;
    }
    const reading = memberReading(member, data.name);
    const uses = memberUses(
      currentSources.source,
      actorSlug(modulePath),
      member,
    ).map(id => fileLabel(currentSources.source.files[id]));
    if (
      !(await confirm({
        title: `Delete ${member.kind === 'event' ? 'event' : 'block'}`,
        message: uses.length
          ? `Delete “${reading}”? The code in ${uses.join(', ')} uses it, ` +
            'and will stop working where it does.'
          : `Delete “${reading}”? No code uses it.`,
      }))
    ) {
      return false;
    }
    const mine = (data.members ?? []).filter(one => one.kind === member.kind);
    const at = mine.findIndex(one => one.id === member.id);
    const next = mine[at + 1] ?? mine[at - 1];
    edit(removeMember(data, member.id));
    setReturnTo(next?.id ?? `new-${member.kind}`);
    return true;
  };

  const deleteStep = async (at: number): Promise<boolean> => {
    const step = data?.steps?.[at];
    if (
      !data ||
      !step ||
      !(await confirm({
        title: 'Delete step',
        message: `Delete “${step.name}”? ${data.name} stops doing it every frame.`,
      }))
    ) {
      return false;
    }
    const left = (data.steps ?? []).length - 1;
    edit(removeActorStep(data, at));
    setReturnTo(left ? `step-${Math.min(at, left - 1)}` : 'new-step');
    return true;
  };

  const deleteTween = async (id: string): Promise<boolean> => {
    const found = data && actorTweenAt(data, id);
    if (!data || !found) {
      return false;
    }
    const uses = tweenUses(currentSources.source, modulePath, id).map(one =>
      fileLabel(currentSources.source.files[one]),
    );
    if (
      !(await confirm({
        title: 'Delete tween',
        message: uses.length
          ? `Delete “${found.tween.name}”? The code in ${uses.join(', ')} ` +
            'plays it, and will play nothing where it does.'
          : `Delete “${found.tween.name}”? No code plays it.`,
      }))
    ) {
      return false;
    }
    const left = (data.tweens ?? []).filter(one => one.id !== id);
    edit(removeActorTween(data, id));
    const next = left[Math.min(found.at, left.length - 1)];
    setReturnTo(next ? `tween-${next.id}` : 'new-tween');
    return true;
  };
  /** Deleted from its own page: back to the Blocks tab, on what took its row. */
  const deleteFromPage = async (deleted: Promise<boolean>) => {
    if (await deleted) {
      setSection('blocks');
      setScript(null);
    }
  };

  /** Its own drawing, opened: a copy of the one it inherits, or a blank one. */
  const drawItsOwn = () => {
    if (data) {
      edit(drawOwn(setLook(data, undefined), inherited));
      setScript({kind: 'drawing'});
    }
  };
  /**
   * A picture, or none, in place of what it looked like: its own drawing
   * goes, since the drawing is what the engine would draw.
   */
  const pictureInstead = async (sprite: string) => {
    if (!data) {
      return;
    }
    if (
      sprite &&
      data.drawing?.body &&
      !(await confirm({
        title: 'Use a picture',
        message: `Show ${sprite} instead? ${data.name}’s drawing is deleted.`,
      }))
    ) {
      return;
    }
    const next = setLook(data, sprite ? {sprite} : undefined);
    if (sprite && next.drawing) {
      const rest = {...next};
      delete rest.drawing;
      edit(rest);
      return;
    }
    edit(next);
  };

  /** Back to drawing as the actor it acts like, its own given up. */
  const dropOwnDrawing = async () => {
    if (
      !data?.drawing ||
      !inherited ||
      !(await confirm({
        title: 'Use the inherited drawing',
        message:
          `Draw ${data.name} as a ${inherited.name} is? ` +
          `${data.name}’s own drawing is deleted.`,
      }))
    ) {
      return;
    }
    const rest = {...data};
    delete rest.drawing;
    edit(rest);
    // The button pressed is gone; Draw its own takes its place, and focus.
    setFocusDrawOwn(true);
  };
  const drawOwnButton = useRef<HTMLButtonElement>(null);
  const [focusDrawOwn, setFocusDrawOwn] = useState(false);
  useEffect(() => {
    if (focusDrawOwn && drawOwnButton.current) {
      drawOwnButton.current.focus();
      setFocusDrawOwn(false);
    }
  });

  const removeOne = async (name: string) => {
    if (
      data &&
      (await confirm({
        title: 'Delete animation',
        message: `Delete ${name}? Code that plays it will play nothing.`,
      }))
    ) {
      edit(removeAnimation(data, name));
      setChosen(undefined);
    }
  };

  // Drawn and shown by its icon, with no pictures to choose
  // (specs/ACTORS_AS_DATA_PLAN.md, step 3).
  const isInterface = data?.for === 'interface';
  // What it may act like: the project's other actors of its own purpose. A
  // game actor acting like an interface one, or the other way, would take
  // traits and a drawing made for the other place.
  const purpose = data?.for ?? 'game';
  const others = useMemo(
    () =>
      projectActorOptions(files).filter(
        ([, path]) =>
          path !== modulePath && purposeOf(files[`${path}.actor`]) === purpose,
      ),
    [files, modulePath, purpose],
  );

  /** What draws it, and the way to that drawing, on the Look tab. */
  const drawingControls = data && (
    <div className={styles.lookActions}>
      {data.drawing ? (
        <>
          <Button
            variant="text"
            size="small"
            startIcon={
              <FontAwesomeV6Icon iconName="pen-to-square" iconStyle="solid" />
            }
            onClick={() => setScript({kind: 'drawing'})}
          >
            Edit drawing
          </Button>
          {inherited && !isReadOnly && (
            <Button
              variant="text"
              size="small"
              onClick={() => void dropOwnDrawing()}
            >
              Draw as a {inherited.name}
            </Button>
          )}
        </>
      ) : (
        <>
          {inherited && (
            <Typography variant="body3" className={styles.note}>
              Drawn as a {inherited.name} is.
            </Typography>
          )}
          {!isReadOnly && (
            <Button
              ref={drawOwnButton}
              variant="text"
              size="small"
              startIcon={
                <FontAwesomeV6Icon iconName="pen-to-square" iconStyle="solid" />
              }
              onClick={drawItsOwn}
            >
              {inherited ? 'Draw its own' : 'Draw it'}
            </Button>
          )}
        </>
      )}
    </div>
  );

  const lookAct = (act: () => void) => () => {
    setLookAt(null);
    act();
  };

  const opened =
    script?.kind === 'member'
      ? data?.members?.find(member => member.id === script.id)
      : undefined;
  if (data && opened) {
    return (
      <div className={styles.code}>
        {!onTrail && (
          <div className={styles.codeHeader}>
            <Button
              variant="text"
              size="extraSmall"
              startIcon={
                <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
              }
              onClick={() => setScript(null)}
            >
              Actor
            </Button>
          </div>
        )}
        <MemberPage
          key={opened.id}
          data={data}
          member={opened}
          contents={contents}
          modulePath={modulePath}
          fileId={fileId}
          isNew={opened.id === fresh}
          isReadOnly={isReadOnly}
          onUpdate={update}
          onDelete={() => void deleteFromPage(deleteOne(opened))}
          onLeave={(before, after) => {
            const now = sources.current;
            const source = renameMember(
              now.source,
              actorSlug(modulePath),
              before,
              after,
            );
            if (source !== now.source) {
              replaceSources({...now, source});
            }
          }}
        />
      </div>
    );
  }

  const backToActor = !onTrail && (
    <div className={styles.codeHeader}>
      <Button
        variant="text"
        size="extraSmall"
        startIcon={
          <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
        }
        onClick={() => setScript(null)}
      >
        Actor
      </Button>
    </div>
  );

  if (data?.drawing && script?.kind === 'drawing') {
    return (
      <div className={styles.code}>
        {backToActor}
        <DrawingPage
          data={data}
          fileId={fileId}
          isReadOnly={isReadOnly}
          onUpdate={update}
        />
      </div>
    );
  }

  const tweenOpen =
    data && script?.kind === 'tween'
      ? actorTweenAt(data, script.id)
      : undefined;
  if (data && tweenOpen) {
    return (
      <div className={styles.code}>
        {backToActor}
        <TweenPage
          data={data}
          tween={tweenOpen.tween}
          fileId={fileId}
          isReadOnly={isReadOnly}
          onUpdate={update}
          onDelete={() => void deleteFromPage(deleteTween(tweenOpen.tween.id))}
        />
      </div>
    );
  }

  const stepAt =
    data && script?.kind === 'step' ? actorStepAt(data, script.id) : undefined;
  const step = stepAt === undefined ? undefined : data?.steps?.[stepAt];
  if (data && step && stepAt !== undefined) {
    return (
      <div className={styles.code}>
        {backToActor}
        <StepPageView
          name={step.name}
          phase={step.phase}
          phases={ACTOR_PHASES}
          everyTick={false}
          problem={name => actorStepProblem(data, stepAt, name)}
          fileId={fileId}
          language="actor"
          isReadOnly={isReadOnly}
          editorKey={`${stepAt}:${step.phase ?? ''}`}
          document={actorStepDocument(data, stepAt)}
          onRename={name =>
            update(now => setActorStep(now, stepAt, one => ({...one, name})))
          }
          onPhase={phase =>
            update(now =>
              setActorStep(now, stepAt, one =>
                phase === undefined ? one : {...one, phase},
              ),
            )
          }
          onDocument={saved =>
            update(now => withActorStepDocument(now, stepAt, saved))
          }
          onDelete={() => void deleteFromPage(deleteStep(stepAt))}
        />
      </div>
    );
  }

  const showingCode = script?.kind === 'code';
  // One header for the actor and its code, the switch between them in it.
  const head = data && (
    <div className={styles.head}>
      <ActorHeading
        fileId={fileId}
        name={data.name}
        modulePath={modulePath}
        isReadOnly={isReadOnly}
      />
      {/* WHAT IT IS FOR IS SAID, NOT CHOSEN. It is decided when the actor
          is made — by the palette tab its Add New Actor was under, or by
          the library — and never changed: a game actor wears pictures and
          an interface actor is drawn, and turning one into the other would
          take away what it has (specs/ACTORS_AS_DATA_PLAN.md). */}
      <Typography variant="body3" component="p" className={styles.purpose}>
        {isInterface ? 'Interface actor' : 'Game actor'}
      </Typography>
      <div className={styles.viewSwitch}>
        <SegmentedButtons
          size="s"
          selectedButtonValue={showingCode ? 'code' : 'editor'}
          onChange={value =>
            setScript(value === 'code' ? {kind: 'code'} : null)
          }
          buttons={[
            {value: 'editor', label: 'Editor'},
            {value: 'code', label: 'Code'},
          ]}
        />
      </div>
      <JavaScriptButton />
    </div>
  );

  if (showingCode) {
    return (
      <div className={styles.editor}>
        {head}
        <div className={styles.codeBlocks}>
          <BlocklyFileEditor
            {...props}
            initialContents={workspaceOf(contents)}
            onChange={next => write(withWorkspace(written.current, next))}
          />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className={styles.editor}>
        {/* Still the Actors mode's page, so still its way out. */}
        <div className={styles.head}>
          <ActorHeading
            fileId={fileId}
            name={
              path
                .split('/')
                .pop()
                ?.replace(/\.actor$/, '') ?? ''
            }
            modulePath={modulePath}
            isReadOnly={isReadOnly}
          />
        </div>
        <Typography variant="body3" className={styles.note}>
          This actor’s file cannot be read.
        </Typography>
      </div>
    );
  }

  return (
    <div className={styles.editor} data-testid="actor-editor">
      {head}
      <div className={styles.body}>
        <div className={styles.panel}>
          <div className={styles.tabs}>
            <SegmentedButtons
              size="xs"
              selectedButtonValue={tab}
              onChange={value => setTab(value as 'traits' | 'effects')}
              buttons={[
                {value: 'traits', label: 'Traits'},
                {value: 'effects', label: 'Effects'},
              ]}
            />
          </div>
          {tab === 'effects' ? (
            <div className={styles.groups}>
              {(data.effects ?? []).length === 0 && (
                <Typography
                  variant="body3"
                  component="p"
                  className={`${styles.note} ${styles.group}`}
                >
                  No effects yet. An effect changes how the actor is drawn: a
                  ripple, a glow, a tint.
                </Typography>
              )}
              {(data.effects ?? []).length > 1 && (
                <Typography
                  variant="body3"
                  component="p"
                  className={`${styles.note} ${styles.group}`}
                >
                  Effects are drawn top first: each one works on the picture the
                  one above it made, so moving them can change the look.
                </Typography>
              )}
              <div
                className={styles.announcer}
                role="status"
                aria-live="polite"
              >
                {effectSaid}
              </div>
              <DndContext
                sensors={effectSensors}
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
                  const to = (data.effects ?? []).findIndex(
                    one => one.effect === over?.id,
                  );
                  if (over && to >= 0) {
                    moveEffectTo(String(active.id), to);
                  }
                }}
              >
                <SortableContext
                  items={(data.effects ?? []).map(one => one.effect)}
                  strategy={verticalListSortingStrategy}
                >
                  {(data.effects ?? []).map((effect, at, all) => (
                    // Pointing or focus only runs the square's preview, which
                    // is hidden from readers; nothing is done.
                    <SortableEffect
                      key={effect.effect}
                      id={effect.effect}
                      isReadOnly={isReadOnly}
                      className={styles.group}
                      aria-label={effectNamed(effect.effect)}
                      onMouseEnter={() => setRunningEffect(effect.effect)}
                      onMouseLeave={() => stopEffect(effect.effect)}
                      onFocus={() => setRunningEffect(effect.effect)}
                      onBlur={() => stopEffect(effect.effect)}
                    >
                      {handle => (
                        <>
                          <div className={styles.groupHead}>
                            {/* Dragged by its picture and name; the buttons
                                beside are the other way (2.5.7). */}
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
                                  effectPreviews.canAnimate &&
                                  runningEffect === effect.effect
                                }
                                label={effectNamed(effect.effect)}
                              />
                              <Typography variant="body2" component="h3">
                                {effectNamed(effect.effect)}
                              </Typography>
                            </div>
                            <div className={styles.groupActions}>
                              {/* The effect itself, opened in the effect editor, a
                          step on the trail; then this actor's use of it. */}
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
                              {/* Moving without a drag (2.5.7). Never
                                  disabled at an end, which would drop the
                                  focus; there it says so instead. */}
                              {!isReadOnly && all.length > 1 && (
                                <>
                                  <IconAction
                                    label={`Move ${effectNamed(effect.effect)} up`}
                                    icon="arrow-up"
                                    onClick={() =>
                                      moveEffectTo(effect.effect, at - 1)
                                    }
                                  />
                                  <IconAction
                                    label={`Move ${effectNamed(effect.effect)} down`}
                                    icon="arrow-down"
                                    onClick={() =>
                                      moveEffectTo(effect.effect, at + 1)
                                    }
                                  />
                                </>
                              )}
                              {/* Off this actor; the effect stays in the project. */}
                              {!isReadOnly && (
                                <IconAction
                                  label={`Remove ${effectNamed(effect.effect)}`}
                                  icon="trash"
                                  onClick={() =>
                                    edit(removeEffect(data, effect.effect))
                                  }
                                />
                              )}
                            </div>
                          </div>
                          {/* How it starts; code and animations turn it on and
                      off while the game runs. */}
                          <ValueField
                            name={`effect-${effect.effect}-on`}
                            label="Enabled"
                            type="boolean"
                            value={String(effect.on)}
                            isReadOnly={isReadOnly}
                            onValue={text =>
                              edit(
                                switchEffect(
                                  data,
                                  effect.effect,
                                  text === 'true',
                                ),
                              )
                            }
                          />
                          {effectSettings(effect).map(setting => (
                            <ValueField
                              key={`${setting.param}-${setting.socket}`}
                              name={`effect-${effect.effect}-${setting.param}-${setting.socket}`}
                              label={capitalize(setting.label)}
                              type={setting.type}
                              value={setting.value}
                              range={setting.range}
                              pictures={effectPictureNames}
                              isReadOnly={isReadOnly}
                              onValue={text =>
                                edit(
                                  setEffectSetting(
                                    data,
                                    effect.effect,
                                    setting,
                                    text,
                                  ),
                                )
                              }
                            />
                          ))}
                        </>
                      )}
                    </SortableEffect>
                  ))}
                </SortableContext>
              </DndContext>
            </div>
          ) : (
            <div className={styles.groups}>
              {/* What kind of thing it is, beyond its traits. */}
              <section className={styles.group} aria-label="What it is">
                <SimpleDropdown
                  name="actor-acts-like"
                  labelText="Acts like"
                  size="s"
                  disabled={isReadOnly}
                  selectedValue={data.actsLike ?? ''}
                  items={[
                    {value: '', text: '(nothing else)'},
                    ...others.map(([name, path]) => ({
                      value: path,
                      text: name,
                    })),
                    // Named even when it is not in the project, so the field
                    // never says otherwise.
                    ...(data.actsLike &&
                    !others.some(([, path]) => path === data.actsLike)
                      ? [{value: data.actsLike, text: data.actsLike}]
                      : []),
                  ]}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    edit(setActsLike(data, event.target.value || undefined))
                  }
                />
              </section>
              {/* The actor's own properties, closed until asked for as a
                  trait is, and each with its starting value. */}
              <section
                ref={selfGroup}
                className={styles.traits}
                aria-label="Self"
              >
                <Accordion
                  className={mapStyles.inspectorAccordion}
                  items={[
                    {
                      id: 'self',
                      label: (
                        <Typography variant="body2" component="span">
                          <strong>Self</strong>
                        </Typography>
                      ),
                      content: (
                        <div className={mapStyles.inspectorGroup}>
                          {(data.properties ?? []).map(property => (
                            <SelfProperty
                              key={property.name}
                              property={property}
                              pictures={pictureNames}
                              data={data}
                              fileId={fileId}
                              modulePath={modulePath}
                              source={currentSources.source}
                              onEdit={edit}
                              // An edit reaches other files, so the project
                              // is replaced, and the editors open on them
                              // read it again.
                              onProject={source =>
                                replaceSources({...currentSources, source})
                              }
                              isReadOnly={isReadOnly}
                              onGone={renamedTo =>
                                setSelfFocus({renamedTo, on: contents})
                              }
                            />
                          ))}
                          {!isReadOnly &&
                            (adding ? (
                              <PropertyForm
                                name="self-new"
                                label="New property"
                                initialName=""
                                initialType="number"
                                submit="Add"
                                problem={name => renameProblem(data, '', name)}
                                onSubmit={(name, type) => {
                                  edit(addProperty(data, name, type));
                                  setAdding(false);
                                  setSelfNext(
                                    `[name^="self-${CSS.escape(name)}"]`,
                                  );
                                }}
                                onCancel={() => {
                                  setAdding(false);
                                  setSelfNext('[data-add-property]');
                                }}
                              />
                            ) : (
                              <div className={styles.acts}>
                                <Button
                                  variant="outlined"
                                  color="secondary"
                                  size="small"
                                  data-add-property
                                  onClick={() => {
                                    setAdding(true);
                                    setSelfNext('input[name="self-new-name"]');
                                  }}
                                >
                                  Add property
                                </Button>
                              </div>
                            ))}
                        </div>
                      ),
                    },
                  ]}
                />
              </section>
              {taken.length > 0 && (
                // The Map Editor's inspector, so a trait reads the same in
                // both: closed until asked for, its description first and its
                // values in the same controls (`ValueField`).
                <div ref={traitList} className={styles.traits}>
                  <Typography
                    variant="body2"
                    component="h3"
                    className={styles.traitsHead}
                  >
                    Traits
                  </Typography>
                  <Accordion
                    className={mapStyles.inspectorAccordion}
                    items={taken.map(trait => ({
                      id: trait.value,
                      label: (
                        <Typography
                          variant="body2"
                          component="span"
                          data-trait={trait.value}
                        >
                          <strong>{trait.name}</strong>
                        </Typography>
                      ),
                      content: (
                        <div className={mapStyles.inspectorGroup}>
                          {trait.description && (
                            <Typography
                              variant="body3"
                              component="p"
                              className={styles.note}
                            >
                              {trait.description}
                            </Typography>
                          )}
                          {trait.properties
                            .filter(property => takesValue(property.type))
                            .map(property => (
                              <ValueField
                                key={property.setter}
                                name={`trait-${property.setter}`}
                                label={capitalize(property.name)}
                                type={property.type}
                                pictures={pictureNames}
                                value={
                                  valueText(
                                    (data.values ?? []).find(
                                      value => value.setter === property.setter,
                                    ),
                                  ) ?? property.default
                                }
                                isReadOnly={isReadOnly}
                                onValue={text =>
                                  edit(setValue(data, property, text))
                                }
                              />
                            ))}
                          <div className={styles.traitActions}>
                            {/* Where the trait is written: its rule, opened
                                as a step on the trail, which is how a learner
                                reads what a trait does and changes it
                                (specs/ACTORS_AS_DATA_PLAN.md, step 7). */}
                            {ruleSource && trait.rulePath && (
                              <Button
                                variant="text"
                                size="extraSmall"
                                aria-label={`Open the ${trait.rule} rule`}
                                onClick={() =>
                                  void requestFileAct({
                                    act: 'open',
                                    path: `${trait.rulePath}.rule`,
                                  })
                                }
                              >
                                Rule
                              </Button>
                            )}
                            {!isReadOnly && (
                              <Button
                                variant="text"
                                size="extraSmall"
                                aria-label={`Remove ${trait.name}`}
                                onClick={() => edit(removeTrait(data, trait))}
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        </div>
                      ),
                    }))}
                  />
                </div>
              )}
            </div>
          )}
          {!isReadOnly && tab === 'effects' && (
            <div className={styles.foot}>
              <Button
                variant="outlined"
                color="secondary"
                size="small"
                fullWidth
                aria-haspopup="dialog"
                startIcon={
                  <FontAwesomeV6Icon iconName="plus" iconStyle="solid" />
                }
                onClick={() => setPicking(true)}
              >
                Add Effect
              </Button>
              {picking && (
                <EffectPicker
                  title="Add Effect"
                  own={picture}
                  hidden={(data.effects ?? []).map(one => one.effect)}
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
                          made =>
                            made && `effects/${made.replace(/\.effect$/, '')}`,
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
            </div>
          )}
          {!isReadOnly && tab === 'traits' && (
            <div className={styles.foot}>
              <Button
                variant="outlined"
                color="secondary"
                size="small"
                fullWidth
                aria-haspopup="menu"
                startIcon={
                  <FontAwesomeV6Icon
                    iconName="wand-magic-sparkles"
                    iconStyle="solid"
                  />
                }
                onClick={event => setEnhanceAt(event.currentTarget)}
              >
                Enhance Actor
              </Button>
              <Menu
                open={Boolean(enhanceAt)}
                anchorEl={enhanceAt}
                onClose={() => setEnhanceAt(null)}
              >
                {untaken.map(choice => (
                  <MenuItem
                    key={choice.value}
                    onClick={() => {
                      setEnhanceAt(null);
                      setJustAdded(choice.value);
                      edit(addTrait(data, choice.value));
                    }}
                  >
                    <ListItemText
                      primary={choice.name}
                      secondary={choice.rule}
                    />
                  </MenuItem>
                ))}
                {untaken.length > 0 && <Divider />}
                <MenuItem
                  onClick={() => {
                    setEnhanceAt(null);
                    void requestActorEnhance({
                      kind: 'actor',
                      path: modulePath,
                      name: data.name,
                    });
                  }}
                >
                  <ListItemText>Enhancements…</ListItemText>
                </MenuItem>
              </Menu>
            </div>
          )}
        </div>
        <div className={styles.main}>
          {/* WHAT IT LOOKS LIKE AND WHAT IT ADDS TO THE LANGUAGE, the two
              things about an actor that need room (specs/ACTOR_BLOCKS_PLAN.md,
              step 2). The panel stays what it is. */}
          <div className={styles.mainTabs}>
            <Tabs
              name={sectionTabs}
              type="secondary"
              size="s"
              hidePanels
              defaultSelectedTabValue={section}
              onChange={value => setSection(value as typeof section)}
              tabs={[
                {value: 'look', text: 'Look', tabContent: null},
                {value: 'blocks', text: 'Blocks', tabContent: null},
              ]}
            />
          </div>
          <div
            role="tabpanel"
            id={`${sectionTabs}-panel-${section}`}
            aria-labelledby={`${sectionTabs}-tab-${section}`}
            className={section === 'look' ? styles.preview : styles.blocksPanel}
          >
            {section === 'blocks' ? (
              <MembersTab
                data={data}
                contents={contents}
                modulePath={modulePath}
                isReadOnly={isReadOnly}
                onEdit={member => openMember(member.id)}
                onDelete={member => void deleteOne(member)}
                onNew={kind => {
                  const member = newMember(data, kind);
                  edit(addMember(data, member));
                  setFresh(member.id);
                  openMember(member.id);
                }}
                onEditStep={at => {
                  setReturnTo(`step-${at}`);
                  setScript({kind: 'step', id: actorStepId(at)});
                }}
                onDeleteStep={at => void deleteStep(at)}
                onEditTween={id => {
                  setReturnTo(`tween-${id}`);
                  setScript({kind: 'tween', id});
                }}
                onDeleteTween={id => void deleteTween(id)}
                onNewTween={() => {
                  const made = addActorTween(data);
                  edit(made.data);
                  setReturnTo(`tween-${made.id}`);
                  setScript({kind: 'tween', id: made.id});
                }}
                onNewStep={() => {
                  const made = addActorStep(data);
                  edit(made.data);
                  setReturnTo(`step-${made.at}`);
                  setScript({kind: 'step', id: actorStepId(made.at)});
                }}
                focusEdit={returnTo}
                onFocused={() => setReturnTo(null)}
              />
            ) : (
              <>
                {data.isData ? (
                  <Typography variant="body3" className={styles.note}>
                    {data.name} is a record: it is kept and found by code, and
                    is never drawn, so it has no look and no animations.
                  </Typography>
                ) : (
                  <>
                    <div
                      className={styles.picture}
                      style={{background: DEFAULT_BACKDROP_COLOR}}
                    >
                      {/* The chosen animation at its start, painted here from the
                      project's pictures; the sandbox's picture of the actor when
                      there is none to paint (`TimelineThumb`). */}
                      {shown ? (
                        <span
                          role="img"
                          aria-label={`${data.name}, ${selected} at ${
                            Math.round(time * 10) / 10
                          } seconds`}
                        >
                          <TimelineThumb
                            timeline={shown}
                            imageFor={imageFor}
                            size={PREVIEW_SIZE}
                            playing={false}
                            at={time}
                          />
                        </span>
                      ) : picture ? (
                        <img
                          src={picture}
                          alt={`${data.name}, as it is drawn`}
                        />
                      ) : (
                        <Typography variant="body3" className={styles.note}>
                          {data.name}
                        </Typography>
                      )}
                    </div>
                    {isInterface ? (
                      // Drawn, and shown by its icon (specs/ACTORS_AS_DATA_PLAN.md,
                      // step 3): no pictures to choose.
                      <>
                        <ActorIconPicker
                          selected={data.icon}
                          onChange={icon => edit(setIcon(data, icon))}
                          isReadOnly={isReadOnly}
                        />
                        {drawingControls}
                      </>
                    ) : (
                      <>
                        <SimpleDropdown
                          name="actor-look"
                          labelText="Looks like"
                          size="s"
                          disabled={isReadOnly}
                          selectedValue={lookValue}
                          items={looks}
                          onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                            if (event.target.value === ANIMATED) {
                              return;
                            }
                            if (event.target.value === FROM_LIBRARY) {
                              fromLibrary();
                              return;
                            }
                            const value = event.target.value.replace(
                              /^sprite:/,
                              '',
                            );
                            if (!value && !data.drawing && !inherited) {
                              drawItsOwn();
                              return;
                            }
                            void pictureInstead(value);
                          }}
                        />
                        {!lookValue && drawingControls}
                        {/* THE WAY TO ITS PICTURES, where the picture is
                    (specs/SHELL_FINISH_PLAN.md, step 4): Edit opens the one it
                    looks like, as a step on the trail; the menu makes, brings in,
                    renames and deletes them. */}
                        <div className={styles.lookActions}>
                          {lookFile && (
                            <Button
                              variant="text"
                              size="small"
                              startIcon={
                                <FontAwesomeV6Icon
                                  iconName="pen-to-square"
                                  iconStyle="solid"
                                />
                              }
                              onClick={() =>
                                void requestFileAct({
                                  act: 'open',
                                  fileId: lookFile.id,
                                })
                              }
                            >
                              Edit picture
                            </Button>
                          )}
                          {!isReadOnly && (
                            <Button
                              variant="text"
                              size="small"
                              aria-haspopup="menu"
                              aria-expanded={lookAt !== null}
                              endIcon={
                                <FontAwesomeV6Icon
                                  iconName="chevron-down"
                                  iconStyle="solid"
                                />
                              }
                              onClick={event => setLookAt(event.currentTarget)}
                            >
                              Pictures
                            </Button>
                          )}
                          {lookAt && (
                            <Menu
                              open
                              anchorEl={lookAt}
                              onClose={() => setLookAt(null)}
                            >
                              <MenuItem
                                onClick={lookAct(() =>
                                  lookThen(
                                    () =>
                                      requestFileAct({
                                        act: 'make',
                                        folder: 'sprites',
                                        open: false,
                                      }),
                                    {open: true},
                                  ),
                                )}
                              >
                                <ListItemText>New picture…</ListItemText>
                              </MenuItem>
                              <MenuItem onClick={lookAct(fromLibrary)}>
                                <ListItemText>
                                  Animation from the library…
                                </ListItemText>
                              </MenuItem>
                              <MenuItem
                                onClick={lookAct(
                                  () =>
                                    void requestFileAct({
                                      act: 'upload',
                                      folder: 'sprites',
                                    }),
                                )}
                              >
                                <ListItemText>Upload a picture…</ListItemText>
                              </MenuItem>
                              <MenuItem
                                onClick={lookAct(() =>
                                  lookThen(
                                    () =>
                                      requestFileAct({
                                        act: 'draw',
                                        folder: 'sprites',
                                      }),
                                    {open: false},
                                  ),
                                )}
                              >
                                <ListItemText>
                                  Draw a picture with AI…
                                </ListItemText>
                              </MenuItem>
                              {lookFile && <Divider />}
                              {lookFile && (
                                <MenuItem
                                  onClick={lookAct(
                                    () =>
                                      void requestFileAct({
                                        act: 'rename',
                                        fileId: lookFile.id,
                                      }),
                                  )}
                                >
                                  <ListItemText>
                                    Rename {fileLabel(lookFile)}…
                                  </ListItemText>
                                </MenuItem>
                              )}
                              {lookFile && (
                                <MenuItem
                                  onClick={lookAct(
                                    () =>
                                      void requestFileAct({
                                        act: 'clone',
                                        fileId: lookFile.id,
                                      }),
                                  )}
                                >
                                  <ListItemText>
                                    Clone {fileLabel(lookFile)}…
                                  </ListItemText>
                                </MenuItem>
                              )}
                              {lookFile && (
                                <MenuItem
                                  onClick={lookAct(
                                    () =>
                                      void requestFileAct({
                                        act: 'delete',
                                        fileId: lookFile.id,
                                      }),
                                  )}
                                >
                                  <ListItemText>
                                    Delete {fileLabel(lookFile)}…
                                  </ListItemText>
                                </MenuItem>
                              )}
                            </Menu>
                          )}
                        </div>
                      </>
                    )}
                    <AnimationRow
                      names={names}
                      selected={selected}
                      loop={Boolean(
                        selected && data.animations?.[selected]?.loop,
                      )}
                      onSelect={setChosen}
                      onAdd={() => void newAnimation()}
                      onRename={name => void renameOne(name)}
                      onRemove={name => void removeOne(name)}
                      onLoop={(name, loop) =>
                        edit(setAnimationLoop(data, name, loop))
                      }
                      isReadOnly={isReadOnly}
                    />
                    {selected && chosenTimeline && (
                      <>
                        <TimelineStrip
                          name={selected}
                          timeline={chosenTimeline}
                          time={time}
                          onTime={setTime}
                          effectName={path => effectNamed(path)}
                          selectedKey={selectedKey}
                          onSelectKey={setSelectedKey}
                          onMoveKey={
                            isReadOnly
                              ? undefined
                              : (property, from, to) => {
                                  edit(
                                    moveAnimationKey(
                                      data,
                                      selected,
                                      property,
                                      from,
                                      to,
                                    ),
                                  );
                                  setSelectedKey({property, at: to});
                                }
                          }
                          onDeleteKey={
                            isReadOnly
                              ? undefined
                              : (property, at) => {
                                  edit(
                                    removeAnimationKey(
                                      data,
                                      selected,
                                      property,
                                      at,
                                    ),
                                  );
                                  setSelectedKey(undefined);
                                }
                          }
                          onAddFrames={
                            isReadOnly || isInterface
                              ? undefined
                              : () => setAddingFrames(true)
                          }
                          onLength={
                            isReadOnly
                              ? undefined
                              : length =>
                                  edit(
                                    setAnimationLength(data, selected, length),
                                  )
                          }
                        />
                        <MomentPanel
                          timeline={chosenTimeline}
                          time={time}
                          pictures={isInterface ? undefined : pictureNames}
                          effects={(data.effects ?? []).map(effect => ({
                            path: effect.effect,
                            name: effectNamed(effect.effect),
                          }))}
                          onSet={(property, value) =>
                            edit(
                              setAnimationKey(
                                data,
                                selected,
                                property,
                                time,
                                value,
                              ),
                            )
                          }
                          isReadOnly={isReadOnly}
                        />
                        {Object.keys(chosenTimeline.tracks).some(track =>
                          track.startsWith('effect:'),
                        ) && (
                          // A shader, which only the game runs.
                          <Typography variant="body3" className={styles.note}>
                            Effects are not shown here. Run the game to see
                            them.
                          </Typography>
                        )}
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {addingFrames && selected && (
        <AddFramesDialog
          sheets={sheets}
          images={projectImages}
          onAdd={(sprite, cells, frameRate) => {
            setAddingFrames(false);
            edit(
              addAnimationFrames(
                data,
                selected,
                sprite,
                cells,
                time,
                frameRate,
              ),
            );
          }}
          onCancel={() => setAddingFrames(false)}
        />
      )}
    </div>
  );
};

/**
 * An actor's file. Always the Actor Editor: an actor is data and events,
 * and no actor is opened as a `define actor` (specs/ACTORS_AS_DATA_PLAN.md,
 * step 5). A file that is not data says it cannot be read.
 */
export const ActorFileEditor = ActorEditor;
