// The Actor Creator: the frame, and the first question it asks.
//
// `New actor` asked for a name and wrote `define actor named ⟨Chaser⟩` and
// nothing else, leaving everything that makes it an actor to a learner who had
// to know four separate things first (specs/ACTOR_CREATION_WIZARD.md). This is
// the frame that asks them instead — a sequence of steps, each a question with
// a visible answer, ending in a file worth opening.
//
// THE ABILITIES STEP IS THE ENHANCE DIALOG'S LIST, and the dialog is this
// step in a frame of its own. It once took one row and closed, on the reading
// that "give this actor one more thing", asked from the actor's own menu or
// the wand on its `define actor`, is a different act from building one up;
// at thirty rows it was the same question drawn twice. What the two share is
// the checklist and the fold that applies it (`enhance/EnhancementChecklist`,
// `enhanceWith`); what differs is the title and the button.
//
// The picture step needed no lifting at all. What it shows is whole
// pictures and whole animations, and both already have a component that draws
// one — `appearance/CellThumb` and `appearance/AnimationPreview` — so
// it asks for them directly rather than borrowing a grid built to offer the
// CELLS of a spritesheet, which is a question an actor's `set sprite` does not
// ask (it names a file).
//
// STEP ONE IS THREE DOORS, and two of them fill in the steps after: a copied
// Crawler already has a sprite and already patrols, so the picture step will
// open on its picture and the shelf will show its verbs as things it has. None
// of that needs remembering — `Enhancement.applied` already reads an actor's
// own chain, and the picture step's answer is the source's own `set sprite`
// row. The wizard shows what is there rather than what it did.
//
// COPYING AND TEMPLATING ARE SEPARATE DOORS although both start from
// something, because they differ in everything but the sentence: a copy is a
// clone of a file the learner owns, resolved so it is a copy rather than a
// reference, and a template is an import that writes every file the actor's
// rows name — seven, for a Coin. And the learner's thought differs too:
// "another one like my Crawler" is not "one of theirs, to start from".
//
// AND IT CAN BE LEFT AT ANY STEP WITH THE ACTOR MADE, which is the one thing
// the wizard took away. `New actor` asked for a name and opened a file: one
// press for a learner who knew exactly what they wanted and wanted nothing
// else. Through three steps that became three Nexts, each answerable with
// nothing — a learner walked past two questions to get what used to be the
// first answer. So every step before the last carries `Create it now`, which
// makes the actor out of the answers given and asks nothing further. The steps
// after it are offers, and an offer you cannot decline is a demand.
//
// IT WRITES ONCE, AT THE END, and an earlier draft of this had it writing at
// the end of step one on the grounds that cloning and importing write files.
// They do not: both are pure transforms over a project source, and so is
// `Enhancement.apply`. So the wizard collects answers and the caller performs
// them in one go — which is what makes Back work at all, and what means a
// wizard somebody walks out of leaves nothing behind.
//
// A DRAWN PICTURE IS THE ONE EXCEPTION, and it has to be: what a generator
// answers with is bytes, and what a `set sprite` row names is a file. So the
// picture is written when the learner presses on from the step that made it,
// and the actor still lands in one go afterwards. Walking out after that
// leaves the picture in the project — which is the right leftover, being a
// thing the learner asked for and can see.

import {Button as MuiButton, Typography} from '@mui/material';
import {useMemo, useState} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import TextField from '@code-dot-org/component-library/textField';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {AnimationPreview} from '../../appearance/AnimationPreview';
import {CellThumb} from '../../appearance/CellThumb';
import {BuildPicture} from '../../appearance/fromWords/BuildPicture';
import {characterAnimations} from '../../appearance/fromWords/characterAnimations';
import type {BuildKind} from '../../appearance/fromWords/sentences';
import {DescribePicture} from '../../appearance/generate/DescribePicture';
import type {
  GeneratedPicture,
  ImageGenerator,
} from '../../appearance/generate/imageGenerator';
import type {ImageKind} from '../../appearance/generate/imagePrompts';
import type {TileScale} from '../../appearance/generate/ScaleGrid';
import type {StockAnimation} from '../../appearance/stock';
import type {PaletteTab} from '../actorPurpose';
import {
  allAnswered,
  EnhancementChecklist,
  NO_PICKS,
  withAnswer,
  withPick,
} from '../enhance/EnhancementChecklist';
import {
  enhancementsFor,
  enhanceWith,
  type EnhanceTarget,
} from '../enhance/enhancements';
import {cellStyle, type StockPicture} from '../stock/picture';

import styles from './actorCreator.module.css';
import type {ActorLook} from './actorLook';

/** A kept picture as a look: a still, or a built character's animations. */
const lookOfKept = (file: string, picture: GeneratedPicture): ActorLook =>
  picture.cell
    ? {
        kind: 'sprite',
        value: file,
        animations: characterAnimations(file, picture.cell),
      }
    : {kind: 'sprite', value: file};

/** What a kept picture measures, for the scale: one frame of a strip. */
const drawnOf = (picture: GeneratedPicture) =>
  picture.cell
    ? {width: picture.cell, height: picture.cell}
    : {width: picture.width, height: picture.height};

/** Where a new actor comes from. */
export type OriginKind = 'new' | 'copy' | 'template';

/** One actor the project already has, offered to be copied. */
export interface CopyableActor {
  /** The file to clone. */
  fileId: string;
  name: string;
  /** A picture to draw it by, where the registries have one. */
  picture?: string;
  /** What it already looks like, which the picture step opens on. */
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

/**
 * One animation from the library, to be shown playing: chosen, it is the
 * actor's Main, and its pictures come into the project with it
 * (specs/ANIMATION_PLAN.md).
 */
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
  /**
   * How many tiles it fills, which becomes a `set scale` row in its file.
   *
   * One tile is every actor's default and writes nothing: a row saying "scale
   * 1 by 1" is a row saying nothing, and a file that opens with one is a file
   * that explains a thing nobody did (`generate/ScaleGrid`).
   */
  shape?: {x: number; y: number};
  /**
   * How big the DRAWN picture measures, where one was drawn.
   *
   * The `set scale` row is computed from it: scaling by (x, y) lands on the
   * asked-for box only when the picture is square, and a provider's nearest
   * offered shape rarely is (`create/actorLook.withScale`). Absent for a
   * picture chosen from the project's own grid, which keeps the old
   * arithmetic.
   */
  drawn?: {width?: number; height?: number};
  /**
   * What it is drawn as, or nothing to leave it as it came.
   *
   * Nothing is a real answer rather than an unanswered question: an actor made
   * from nothing has no picture and may want none — an interface actor paints
   * itself — and one copied from something already looks like it.
   */
  look?: ActorLook;
  /**
   * What it is for, when the wizard was asked from a tab of the Actor
   * Palette (specs/PURPOSE_PLAN.md): an actor made from nothing is made for
   * it. Nothing, from a folder's menu, which makes a game's as it always has.
   */
  purpose?: PaletteTab;
}

export interface ActorCreatorProps {
  actors: readonly CopyableActor[];
  templates: readonly ActorTemplate[];
  /** The project's pictures, by file name — what a `set sprite` row stores. */
  sprites: readonly string[];
  /** Those pictures decoded, which is what a canvas can draw. */
  images: Record<string, HTMLImageElement>;
  /** The project's animations, which the tiles play. */
  animations: readonly PickableAnimation[];
  /**
   * Somewhere pictures come from, when a learner describes one instead.
   *
   * Absent means the door is not offered at all rather than offered and
   * broken: a lab with nothing behind it should look like a lab without the
   * feature (`appearance/generate/imageGenerator`).
   */
  drawing?: ImageGenerator;
  /**
   * Keep one of the drawn pictures — write it into the project, and answer
   * with the file name it landed under.
   *
   * The caller's, because writing a file is: what comes back from a generator
   * is bytes, and what a `set sprite` row names is a file in `sprites/`.
   */
  onKeep?: (picture: GeneratedPicture) => Promise<string | undefined>;
  /**
   * Whether a name may be used — the caller's rule, not this dialog's.
   *
   * The same check `New actor` makes, which knows about the project's files
   * and about what a file name may be (`files/FileMenus.nameProblem`). Returns
   * the complaint, or nothing when the name is fine.
   */
  nameProblem?: (name: string) => string | undefined;
  /**
   * The project with this actor in it, and where it landed — WITHOUT writing
   * anything.
   *
   * Every step of making one is a pure transform over a project source, so the
   * wizard can hold the answer to "what would this be?" and show the abilities
   * step what the actor already has. Nothing reaches the learner's project
   * until `onCreate`.
   */
  build: (draft: ActorDraft) => BuiltActor | undefined;
  /**
   * Write it. Answers whether it worked, because this cannot tell: the caller
   * commits and the lab's reconcile gets the last word.
   */
  onCreate: (source: MultiFileSource) => Promise<boolean> | boolean;
  onCancel: () => void;
  /**
   * Which wizard this is: a game's or an interface's, from the palette's tab.
   * An interface's skips the picture: an Interface Actor is drawn, and made
   * from nothing it starts with a drawing the size of its box.
   */
  purpose?: PaletteTab;
}

/** What `build` answers: a project with the actor in it, and its path. */
export interface BuiltActor {
  source: MultiFileSource;
  path: string;
}

/** One door of step one. */
const DOORS: ReadonlyArray<{
  kind: OriginKind;
  name: string;
  what: string;
}> = [
  {
    kind: 'new',
    name: 'Create my own',
    what: 'An empty actor, named and ready to build up.',
  },
  {
    kind: 'copy',
    name: 'Copy one of mine',
    what: 'Start from one this project already has, and change it.',
  },
  {
    kind: 'template',
    name: 'Start from a template',
    what: 'Start from one of the library’s, brought in whole.',
  },
];

/**
 * The steps, in order.
 *
 * A LIST rather than a pair of branches, because the two that are not built
 * yet are the reason this component exists at all: the shell has to be able to
 * say "step 1 of 3" and to move between them before there is anything to move
 * to. What is not here is content, not machinery.
 */
const STEPS = [
  {id: 'origin', title: 'Where does it come from?'},
  {id: 'look', title: 'What does it look like?'},
  {id: 'abilities', title: 'What can it do?'},
] as const;

/** How wide a picture tile is drawn. Tall art is fitted inside it. */
const TILE = 56;

/**
 * What an actor's picture can be asked to be.
 *
 * No backdrop among them: a backdrop is a backdrop because it lives in
 * `backgrounds/`, and one drawn here would land in `sprites/`
 * (`appearance/backgroundsFolder`).
 */
const DRAWABLE: readonly ImageKind[] = ['thing', 'surface'];

export const ActorCreator = ({
  actors,
  templates,
  sprites,
  images,
  animations,
  drawing,
  onKeep,
  nameProblem,
  build,
  onCreate,
  onCancel,
  purpose,
}: ActorCreatorProps) => {
  // An interface's wizard asks nothing about a picture (`purpose`).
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
  const [look, setLook] = useState<ActorLook>();
  /**
   * Whether the picture step has been given over to describing one.
   *
   * A VIEW, not a row: a prompt, a shape and a picture big enough to judge do
   * not fit under the grid, and the picture is the point
   * (`generate/DescribePicture`). The grid is a press away either direction,
   * because the pictures a project already has are still the likelier answer.
   */
  const [describing, setDescribing] = useState(false);
  /** Whether it has been given over to building one from word chips. */
  const [building, setBuilding] = useState(false);
  const [buildKind, setBuildKind] = useState<BuildKind>('character');
  /**
   * How many tiles the actor fills, which is a fact about the ACTOR and not
   * about the picture — so it survives leaving the panel, and is written into
   * the file whatever the picture ends up being.
   */
  const [shape, setShape] = useState<TileScale>({x: 1, y: 1});
  /**
   * How the drawn picture should meet its frame.
   *
   * ASKED HERE TOO, and not only on the sprites shelf. An actor is as often a
   * piece of terrain as a character — the platformer's ground is an actor —
   * and the door cannot tell which from the fact that it is the Actor
   * Creator's. Hard-coding `centered` here told a model "draw only the
   * subject, centred … no ground" over the top of a learner asking for ground
   * (`generate/imagePrompts`).
   */
  const [kind, setKind] = useState<ImageKind>('thing');
  /**
   * A picture that has been drawn and not yet written, which `Next` writes.
   *
   * THE DRAWING IS THE ANSWER once it is on screen. Choosing a picture from
   * the grid takes one press, so a drawn one asking for a second press — under
   * a button a learner has to notice, next to the one they were going to press
   * anyway — is a picture that gets left behind. It was: made, looked at, and
   * not on the actor.
   *
   * Held here rather than in the panel because the way on is here: the panel
   * says what is drawn (`generate/DescribePicture.onDrew`) and this keeps it.
   */
  const [pending, setPending] = useState<GeneratedPicture>();
  /** What the kept picture measures, for the scale — see {@link ActorDraft}. */
  const [drawn, setDrawn] = useState<{width?: number; height?: number}>();
  const [busy, setBusy] = useState(false);
  /**
   * The actor as it would be, once there is enough to say.
   *
   * Built on the way INTO the abilities step and edited by it, so what those
   * rows read is the actor the learner is making rather than the project as it
   * stands. Nothing here is written; `onCreate` is the only thing that writes.
   */
  const [built, setBuilt] = useState<BuiltActor>();
  /**
   * The abilities ticked, in the order they were ticked, and the answers to
   * the questions some of them ask.
   *
   * NOTHING IS APPLIED UNTIL `Create`. The step used to apply one per press of
   * an `Add this` button, which is the same trap the drawing panel had and
   * worse for being needed once PER ability: a press that is not the press you
   * were going to make anyway is a press that gets forgotten
   * (`enhance/EnhancementChecklist`).
   */
  const [picks, setPicks] = useState(NO_PICKS);

  /**
   * The name to write, which is the typed one or the chosen thing's.
   *
   * A template arrives called what the library calls it and a clone has one to
   * vary, so an untouched field is not an unanswered question — it is the
   * answer the door already gave. Only "create my own" starts with nothing.
   */
  const suggested = useMemo(() => {
    if (origin === 'template') {
      return templates.find(one => one.id === source)?.name ?? '';
    }
    if (origin === 'copy') {
      return actors.find(one => one.fileId === source)?.name ?? '';
    }
    return '';
  }, [origin, source, actors, templates]);

  /**
   * What the thing chosen in step one already looks like.
   *
   * The picture step opens on it rather than on an empty grid, which is the
   * whole reason step one comes first: a copied Crawler is already a Crawler.
   */
  const inherited = useMemo(() => {
    if (origin === 'template') {
      return templates.find(one => one.id === source)?.look;
    }
    if (origin === 'copy') {
      return actors.find(one => one.fileId === source)?.look;
    }
    return undefined;
  }, [origin, source, actors, templates]);

  const showing = look ?? inherited;

  const chosenName = name.trim() || suggested;
  const problem = chosenName ? nameProblem?.(chosenName) : undefined;

  /**
   * Whether this step has been answered well enough to leave.
   *
   * The picture step is never unanswered: an actor may have no picture at all,
   * and one that came from something already has whatever it had. So the gate
   * is step one's, and step two's button is a way on rather than a demand.
   */
  const ready =
    origin !== undefined &&
    (origin === 'new' || source !== undefined) &&
    chosenName.length > 0 &&
    problem === undefined;

  const last = at === steps.length - 1;

  /** The actor these rows are about, named as everything else names one. */
  const target: EnhanceTarget | undefined = built && {
    kind: 'actor',
    path: built.path,
    name: chosenName,
  };

  /**
   * The actor with every ticked ability given to it.
   *
   * Applied in the order they were ticked, which is the only order there is,
   * and worked out at the last moment rather than kept: `Enhancement.apply` is
   * a pure transform over a source, so a tick and an untick cost nothing but
   * this fold (specs/ENHANCEMENTS.md).
   */
  const enhanced = (): MultiFileSource | undefined =>
    built && target ? enhanceWith(built.source, target, picks) : built?.source;

  /** Whether everything ticked has the answer it needs — see `allAnswered`. */
  const answered = target ? allAnswered(picks, enhancementsFor(target)) : true;

  /**
   * Write the drawn picture and answer the look that names it, or nothing when
   * the write refused — which is a reason to stay put with the picture still
   * on screen rather than walk on without it.
   *
   * CALLED ONLY WHERE THERE IS ONE, by both callers, and that is not tidiness:
   * an async function runs to its first EVALUATED `await`, so a press with
   * nothing drawn still acts in the tick it always acted in. A press that
   * quietly moved to the next tick would be a different button.
   */
  const keepPending = async (
    picture: GeneratedPicture,
  ): Promise<ActorLook | undefined> => {
    setBusy(true);
    const file = await onKeep?.(picture);
    setBusy(false);
    if (!file) {
      return undefined;
    }
    const kept: ActorLook = lookOfKept(file, picture);
    setLook(kept);
    // …and what it measures, which is what the scale is worked out from. Kept
    // beside the look rather than looked up later: the file has only just been
    // written, and nothing has decoded it yet.
    setDrawn(drawnOf(picture));
    setPending(undefined);
    setDescribing(false);
    setBuilding(false);
    return kept;
  };

  const go = async () => {
    if (!ready || busy) {
      return;
    }

    // Kept on the way past, and the answer carried on in a LOCAL: `setLook`
    // is not read until the next render, and the build below is this one.
    let keeping = look;
    if (pending) {
      const kept = await keepPending(pending);
      if (!kept) {
        return;
      }
      keeping = kept;
    }

    if (!last) {
      // Built on the way in, and rebuilt if the answers behind it changed:
      // walking back to rename the actor and forward again must not leave the
      // abilities step editing the actor that was.
      if (steps[at + 1].id === 'abilities') {
        setBuilt(
          build({
            origin,
            source,
            name: chosenName,
            look: keeping,
            shape,
            drawn,
            purpose,
          }),
        );
        // The ticks were about the actor that WAS. Walking back to rename it
        // and forward again rebuilds it, and an ability ticked against the old
        // one is an answer to a question no longer on screen.
        setPicks(NO_PICKS);
      }
      setAt(step => step + 1);
      return;
    }
    // …with every ticked ability given to it, which is the only moment
    // anything is applied.
    const made = enhanced();
    if (!made) {
      return;
    }
    setBusy(true);
    // Left up on failure rather than closed: the caller's complaint is on
    // screen by then (a name already taken, a write refused), and a wizard
    // that vanished would take the answers with it.
    const done = await onCreate(made);
    setBusy(false);
    if (done) {
      onCancel();
    }
  };

  /**
   * Make it now, out of what has been answered, and ask nothing further.
   *
   * IT REBUILDS, which is the contract `go` already has: walking back and
   * forward rebuilds the actor too, so an enhancement added and then walked
   * away from does not survive either way. Offered only before the last step,
   * where the primary button already says `Create` and `built` is the thing
   * the abilities step has been editing.
   */
  const makeNow = async () => {
    if (!ready || busy || last) {
      return;
    }
    let keeping = look;
    if (pending) {
      const kept = await keepPending(pending);
      if (!kept) {
        return;
      }
      keeping = kept;
    }
    const made = build({
      origin,
      source,
      name: chosenName,
      look: keeping,
      shape,
      drawn,
      purpose,
    });
    if (!made) {
      return;
    }
    setBusy(true);
    const done = await onCreate(made.source);
    setBusy(false);
    if (done) {
      onCancel();
    }
  };

  /** What the chosen door asks next, as tiles. */
  const choices: Array<{
    value: string;
    name: string;
    picture?: StockPicture;
    title: string;
  }> =
    origin === 'copy'
      ? actors.map(one => ({
          value: one.fileId,
          name: one.name,
          picture: one.picture ? {url: one.picture} : undefined,
          title: one.name,
        }))
      : origin === 'template'
        ? templates.map(one => ({
            value: one.id,
            name: one.name,
            picture: one.picture,
            title: `${one.name} — ${one.description}`,
          }))
        : [];

  return (
    <Dialog
      // A place to make something, not a warning that interrupts — the same
      // note every picker in this lab carries about `Dialog`'s default role.
      role="dialog"
      title="New actor"
      description="A few questions, and you can change every answer afterwards."
      onClose={onCancel}
      closeLabel="Close"
      primaryButtonProps={{
        children: busy
          ? last
            ? 'Making…'
            : 'Keeping the picture…'
          : last
            ? 'Create'
            : 'Next',
        disabled: !ready || busy || (last && !answered),
        onClick: () => void go(),
      }}
      secondaryButtonProps={{
        children: at === 0 ? 'Cancel' : 'Back',
        onClick: at === 0 ? onCancel : () => setAt(step => step - 1),
      }}
      customContent={
        <div className={styles.body}>
          <div className={styles.heading}>
            <Typography variant="body4" className={styles.progress}>
              {`Step ${at + 1} of ${steps.length} — ${steps[at].title}`}
            </Typography>
            {!last && (
              // The way out. Quiet, because the steps after this one are worth
              // walking through — and visible, because a learner who knows
              // what they want should not have to answer two more questions
              // with nothing to get there.
              <MuiButton
                variant="text"
                color="secondary"
                size="small"
                className={styles.now}
                disabled={!ready || busy}
                onClick={() => void makeNow()}
              >
                <Typography component="span" variant="body4" color="inherit">
                  Create it now
                </Typography>
              </MuiButton>
            )}
          </div>

          {steps[at].id === 'origin' && (
            <>
              <ul className={styles.doors}>
                {DOORS.map(door => (
                  <li key={door.kind} style={{display: 'contents'}}>
                    <MuiButton
                      variant={origin === door.kind ? 'contained' : 'outlined'}
                      color="secondary"
                      fullWidth
                      className={styles.door}
                      aria-pressed={origin === door.kind}
                      onClick={() => {
                        setOrigin(door.kind);
                        // The other door's answer is not this one's. Kept, and the
                        // wizard would offer a stock id as a file to clone.
                        setSource(undefined);
                      }}
                    >
                      <Typography
                        component="span"
                        variant="body3"
                        color="inherit"
                        className={styles.doorName}
                      >
                        {door.name}
                      </Typography>
                      <Typography
                        component="span"
                        variant="body4"
                        color="inherit"
                        className={styles.doorWhat}
                      >
                        {door.what}
                      </Typography>
                    </MuiButton>
                  </li>
                ))}
              </ul>

              {origin !== undefined && origin !== 'new' && (
                <>
                  <ul className={styles.choices}>
                    {choices.map(choice => (
                      <li key={choice.value}>
                        <MuiButton
                          variant={
                            source === choice.value ? 'contained' : 'outlined'
                          }
                          color="secondary"
                          className={styles.choice}
                          aria-pressed={source === choice.value}
                          aria-label={choice.name}
                          title={choice.title}
                          onClick={() => setSource(choice.value)}
                        >
                          <span className={styles.picture}>
                            {choice.picture?.cell ? (
                              <span style={cellStyle(choice.picture)} />
                            ) : choice.picture ? (
                              <img src={choice.picture.url} alt="" />
                            ) : (
                              <span
                                className={styles.initial}
                                aria-hidden="true"
                              >
                                {choice.name.trim().charAt(0).toUpperCase()}
                              </span>
                            )}
                          </span>
                          <Typography
                            component="span"
                            variant="body4"
                            color="inherit"
                            className={styles.choiceName}
                          >
                            {choice.name}
                          </Typography>
                        </MuiButton>
                      </li>
                    ))}
                  </ul>
                  {choices.length === 0 && (
                    <Typography variant="body4" className={styles.empty}>
                      {origin === 'copy'
                        ? 'This project has no actors to copy yet.'
                        : 'There are no templates to start from.'}
                    </Typography>
                  )}
                </>
              )}

              {origin !== undefined && (
                // The design system's field, which carries its own label,
                // its own complaint and its own error styling — all three of
                // which this had hand-rolled beside a bare `input`.
                <TextField
                  name="actorName"
                  label="Called"
                  value={name}
                  placeholder={suggested || 'Chaser'}
                  errorMessage={problem}
                  className={styles.field}
                  onChange={event => setName(event.target.value)}
                />
              )}
            </>
          )}

          {steps[at].id === 'look' && describing && (
            <DescribePicture
              drawing={drawing}
              kind={kind}
              kinds={DRAWABLE}
              onKind={setKind}
              placeholder={
                kind === 'thing' ? 'a purple crab' : 'mossy stone bricks'
              }
              // ASKED OF EVERY KIND, a repeating surface included: three
              // tiles wide and two high, joining side to side, is a platform
              // whose picture is the whole platform. `set scale` stretches a
              // sprite rather than repeating it, so the shape has to reach
              // the provider or the platform arrives squashed
              // (`generate/imagePrompts`).
              scale={shape}
              onScale={setShape}
              onDrew={setPending}
              onBack={() => {
                // Choosing from the grid instead is a rejection of the drawn
                // one, so it goes: `Next` must not keep a picture the learner
                // has just walked away from.
                setPending(undefined);
                setDescribing(false);
              }}
              onKeep={onKeep ?? (async () => undefined)}
              // What a described picture MEANS here: this actor's look. The
              // shelf that draws backdrops does something else with the file
              // it gets, which is why the component does neither — and coming
              // back to the grid shows it chosen among the project's own.
              onKept={file => {
                setLook({kind: 'sprite', value: file});
                setPending(undefined);
                setDescribing(false);
              }}
            />
          )}

          {steps[at].id === 'look' && building && onKeep && (
            <BuildPicture
              kind={buildKind}
              kinds={['character', 'object', 'block']}
              onKind={setBuildKind}
              onBuilt={setPending}
              onBack={() => {
                setPending(undefined);
                setBuilding(false);
              }}
            />
          )}

          {steps[at].id === 'look' && !describing && !building && (
            <>
              <ul className={styles.choices}>
                {/* THE PICTURES FIRST, then the animations, which is the order
                    a project holds them in and the order a learner meets them:
                    a still is what most actors are. */}
                {sprites.map(sprite => {
                  const image = images[sprite];
                  const chosen =
                    showing?.kind === 'sprite' && showing.value === sprite;
                  return (
                    <li key={`sprite:${sprite}`}>
                      <MuiButton
                        variant={chosen ? 'contained' : 'outlined'}
                        color="secondary"
                        className={styles.choice}
                        aria-pressed={chosen}
                        aria-label={sprite}
                        title={sprite}
                        onClick={() => {
                          setLook({kind: 'sprite', value: sprite});
                          // Chosen rather than drawn: nothing measured it,
                          // and the old arithmetic is what it keeps.
                          setDrawn(undefined);
                        }}
                      >
                        <span className={styles.picture}>
                          {image && (
                            <CellThumb
                              image={image}
                              cell={{
                                x: 0,
                                y: 0,
                                width: image.width,
                                height: image.height,
                              }}
                              scale={
                                TILE / Math.max(image.width, image.height, 1)
                              }
                            />
                          )}
                        </span>
                        <Typography
                          component="span"
                          variant="body4"
                          color="inherit"
                          className={styles.choiceName}
                        >
                          {sprite.replace(/\.[^.]+$/, '')}
                        </Typography>
                      </MuiButton>
                    </li>
                  );
                })}
                {animations.map(one => {
                  const chosen =
                    showing?.kind === 'animation' && showing.value === one.id;
                  return (
                    <li key={`animation:${one.id}`}>
                      <MuiButton
                        variant={chosen ? 'contained' : 'outlined'}
                        color="secondary"
                        className={styles.choice}
                        aria-pressed={chosen}
                        aria-label={one.name}
                        title={one.name}
                        onClick={() =>
                          setLook({kind: 'animation', value: one.id})
                        }
                      >
                        <span className={styles.picture}>
                          <AnimationPreview animation={one.animation} />
                        </span>
                        <Typography
                          component="span"
                          variant="body4"
                          color="inherit"
                          className={styles.choiceName}
                        >
                          {one.name}
                        </Typography>
                      </MuiButton>
                    </li>
                  );
                })}
              </ul>
              {sprites.length === 0 && animations.length === 0 && (
                <Typography variant="body4" className={styles.empty}>
                  This project has no pictures yet. You can give it one
                  afterwards.
                </Typography>
              )}
              {showing === undefined && (
                <Typography variant="body4" className={styles.empty}>
                  Or none — an actor that paints itself needs no picture.
                </Typography>
              )}
              {drawing && (
                // The way into the panel. A press rather than a field, because
                // describing one takes the whole view: a prompt, a shape and a
                // picture big enough to judge do not fit under this grid
                // (`generate/DescribePicture`).
                <MuiButton
                  variant="outlined"
                  color="secondary"
                  className={styles.describe}
                  onClick={() => setDescribing(true)}
                >
                  <Typography component="span" variant="body3" color="inherit">
                    Or describe one to be drawn…
                  </Typography>
                </MuiButton>
              )}
              {onKeep && (
                <MuiButton
                  variant="outlined"
                  color="secondary"
                  className={styles.describe}
                  onClick={() => setBuilding(true)}
                >
                  <Typography component="span" variant="body3" color="inherit">
                    Or build one from words…
                  </Typography>
                </MuiButton>
              )}
            </>
          )}

          {/* NO BUTTON UNDER IT. Ticking is the whole act, and `Create` is
              what applies them — which is the press a learner was going to
              make anyway (`enhance/EnhancementChecklist`). */}
          {steps[at].id === 'abilities' && built && target && (
            <EnhancementChecklist
              source={built.source}
              target={target}
              picked={picks.picked}
              onPick={(id, on) =>
                setPicks(was => withPick(was, id, on, built.source, target))
              }
              answers={picks.answers}
              onAnswer={(id, value) =>
                setPicks(was => withAnswer(was, id, value))
              }
              purpose={purpose}
            />
          )}
        </div>
      }
    />
  );
};

export default ActorCreator;
