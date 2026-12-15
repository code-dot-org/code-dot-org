// Building a picture from word chips, laid out as Quest Builder's Images tab
// is: first what to make, then a frame beside a pane holding the sentence,
// its words and Generate. The picture lands in the frame, revealed in
// blocks; the thumbs over it ask how the AI did; Behind the scenes shows the
// words the model was sent, and leads on to how the AI made it.
//
// NOTHING IS DRAWN WHILE THE LEARNER WAITS. Every picture these sentences
// make was drawn ahead of time, eight for each filling (`fromWords/
// imageCache`), so Generate fetches one and puts on no wait for show. Behind
// the scenes says the pictures were drawn ahead of time.
//
// THE HOST KEEPS IT. What is on show is handed up (`onBuilt`), and the
// host's own confirm writes it, as a described picture is
// (`SpritePickerDialog`, `ActorCreator`).

import {Button as MuiButton, IconButton, Typography} from '@mui/material';
import classNames from 'classnames';
import {useEffect, useRef, useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {
  buildPicture,
  NoPictureError,
  pictureVariants,
  type BuiltPicture,
} from './buildPicture';
import {CharacterPreview} from './CharacterPreview';
import {sentPromptsFor, type SentPrompts} from './prompts';
import {
  chosenBodyPlan,
  isComplete,
  promptText,
  sentenceFor,
  type BuildKind,
  type Choices,
} from './sentences';
import BehindTheScenes from './teaching/BehindTheScenes';
import LearningDialog, {type LearningStory} from './teaching/LearningDialog';
import {FirstShowingOnly, PixelReveal, SparkleBurst} from './words/PixelReveal';
import {useWordMenus} from './words/WordMenus';

import styles from './buildPicture.module.scss';

/** Each kind as Quest Builder's New image menu names it. */
const KINDS: Record<BuildKind, {name: string; icon: string; what: string}> = {
  character: {
    name: 'Character',
    icon: 'face-smile',
    what: 'Someone who moves: it idles, walks and jumps',
  },
  object: {
    name: 'Object',
    icon: 'key',
    what: 'A thing to pick up or bump into',
  },
  block: {name: 'Block', icon: 'cube', what: 'Ground to stand on, one tile'},
  place: {name: 'Background', icon: 'image', what: 'A scene behind everything'},
};

/** The verb in front of the sentence, so it reads as an instruction. */
const LEAD = 'Generate';

interface Made {
  picture: BuiltPicture;
  kind: BuildKind;
  choices: Choices;
  /** The words the learner built. */
  prompt: string;
  sent: SentPrompts;
}

export interface BuildPictureProps {
  kind: BuildKind;
  /** The kinds to offer; one alone skips the question. */
  kinds: readonly BuildKind[];
  onKind: (kind: BuildKind) => void;
  /** Said whenever what is on show changes, so the host's confirm can keep it. */
  onBuilt?: (picture?: BuiltPicture) => void;
  /** Back to the pictures the project has. */
  onBack?: () => void;
  /** Why the host could not keep what was built, when it could not. */
  keepProblem?: string;
}

export const BuildPicture = ({
  kind,
  kinds,
  onKind,
  onBuilt,
  onBack,
  keepProblem,
}: BuildPictureProps) => {
  const [step, setStep] = useState<'kind' | 'make'>(
    kinds.length > 1 ? 'kind' : 'make',
  );
  const sentence = sentenceFor(kind);
  const [choices, setChoices] = useState<Choices>({});
  const onBuiltRef = useRef(onBuilt);
  onBuiltRef.current = onBuilt;
  const [loading, setLoading] = useState(false);
  const [made, setMade] = useState<Made>();
  const [variants, setVariants] = useState<number[]>([]);
  const [problem, setProblem] = useState<string>();
  const [story, setStory] = useState<LearningStory>();
  const revealed = useRef(new Set<string>());
  const asked = useRef(0);

  const show = (next?: Made) => {
    setMade(next);
    onBuilt?.(next?.picture);
  };

  const choose = (next: BuildKind) => {
    if (next !== kind) {
      setChoices({});
    }
    onKind(next);
    setStep('make');
  };

  const menus = useWordMenus({
    sentence,
    choices,
    onChange: setChoices,
    disabled: false,
    lead: LEAD,
  });
  const complete = isComplete(sentence, choices);

  /** Fetches a variant of the words as they stand; unnamed, one at random. */
  const load = async (variant?: number) => {
    const ask = ++asked.current;
    setLoading(true);
    setProblem(undefined);
    try {
      let pick = variant;
      if (pick === undefined) {
        show(undefined);
        const known = await pictureVariants(kind, choices);
        if (ask !== asked.current) {
          return;
        }
        setVariants(known);
        if (!known.length) {
          throw new NoPictureError(promptText(sentence, choices));
        }
        pick = known[Math.floor(Math.random() * known.length)];
      }
      const picture = await buildPicture(kind, choices, pick);
      if (ask !== asked.current) {
        return;
      }
      const sent = promptText(sentence, choices, {modelFacing: true});
      show({
        picture,
        kind,
        choices,
        prompt: promptText(sentence, choices),
        sent: sentPromptsFor(sent, kind, chosenBodyPlan(sentence, choices)),
      });
    } catch (error) {
      if (ask !== asked.current) {
        return;
      }
      setProblem(
        error instanceof NoPictureError
          ? 'No picture was made for those words. Try other words.'
          : 'The picture could not be fetched. Check the connection and try again.',
      );
    }
    setLoading(false);
  };

  // The pictures are made already, so words that name one show it at once.
  const words = complete ? JSON.stringify([kind, choices]) : undefined;
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (words) {
      void loadRef.current();
      return;
    }
    asked.current++;
    setLoading(false);
    setVariants([]);
    setProblem(undefined);
    setMade(undefined);
    onBuiltRef.current?.(undefined);
  }, [words]);

  const at = made ? variants.indexOf(made.picture.variant) : -1;
  const turn = (by: number) =>
    void load(variants[(at + by + variants.length) % variants.length]);

  if (step === 'kind') {
    return (
      <div className={styles.kindStep}>
        <Typography variant="h5" component="h3" className={styles.question}>
          What do you want to make?
        </Typography>
        <ul className={styles.kinds}>
          {kinds.map(one => (
            <li key={one}>
              <MuiButton
                variant={one === kind && made ? 'contained' : 'outlined'}
                color="secondary"
                className={styles.kindCard}
                onClick={() => choose(one)}
              >
                <FontAwesomeV6Icon
                  iconName={KINDS[one].icon}
                  iconStyle="solid"
                  className={styles.kindIcon}
                />
                <Typography component="span" variant="body2" color="inherit">
                  <strong>{KINDS[one].name}</strong>
                </Typography>
                <Typography
                  component="span"
                  variant="body4"
                  color="inherit"
                  className={styles.kindWhat}
                >
                  {KINDS[one].what}
                </Typography>
              </MuiButton>
            </li>
          ))}
        </ul>
        {onBack && (
          <MuiButton
            variant="text"
            color="secondary"
            size="small"
            className={styles.back}
            onClick={onBack}
          >
            Choose a picture instead
          </MuiButton>
        )}
      </div>
    );
  }

  const showing = made;
  const picture = made?.picture;
  const strip = picture?.cell !== undefined ? {cell: picture.cell} : undefined;

  return (
    <div className={styles.scene}>
      <div className={styles.srOnly} role="status">
        {made
          ? `Picture ${at + 1} of ${variants.length} is showing.`
          : loading
            ? 'Getting your picture…'
            : ''}
      </div>
      <div className={styles.frameColumn}>
        <div
          className={classNames(
            styles.frame,
            showing && picture && styles.frameFilled,
          )}
        >
          {loading && !made ? (
            <div className={styles.generating}>
              <FontAwesomeV6Icon
                iconName="spinner"
                animationType="spin"
                className={styles.spinner}
                aria-hidden
              />
            </div>
          ) : showing && picture ? (
            <>
              {strip ? (
                <CharacterPreview
                  src={picture.dataUrl}
                  cell={strip.cell}
                  label={made.prompt}
                />
              ) : (
                <img
                  src={picture.dataUrl}
                  alt={made.prompt}
                  className={styles.preview}
                />
              )}
              <FirstShowingOnly
                key={`reveal-${picture.dataUrl.length}-${picture.variant}`}
                id={`${made.prompt}#${picture.variant}`}
                shownIds={revealed}
              >
                <PixelReveal
                  src={picture.dataUrl}
                  crop={
                    strip
                      ? {
                          x: (picture.standing ?? 0) * strip.cell,
                          y: 0,
                          width: strip.cell,
                          height: strip.cell,
                        }
                      : undefined
                  }
                />
                <SparkleBurst />
              </FirstShowingOnly>
            </>
          ) : null}
        </div>
        {made && at >= 0 && (
          <div
            role="group"
            aria-label="Which picture"
            className={styles.variants}
          >
            <IconButton
              size="small"
              aria-label="Previous picture"
              disabled={variants.length < 2}
              onClick={() => turn(-1)}
            >
              <FontAwesomeV6Icon iconName="chevron-left" iconStyle="solid" />
            </IconButton>
            <Typography variant="body3" component="span">
              Picture {at + 1} of {variants.length}
            </Typography>
            <IconButton
              size="small"
              aria-label="Next picture"
              disabled={variants.length < 2}
              onClick={() => turn(1)}
            >
              <FontAwesomeV6Icon iconName="chevron-right" iconStyle="solid" />
            </IconButton>
          </div>
        )}
      </div>

      <section className={styles.pane} aria-label="Make your picture">
        <div className={styles.paneHeader}>
          {kinds.length > 1 ? (
            <MuiButton
              variant="text"
              color="secondary"
              size="small"
              startIcon={
                <FontAwesomeV6Icon iconName="arrow-left" iconStyle="solid" />
              }
              onClick={() => setStep('kind')}
            >
              {KINDS[kind].name}
            </MuiButton>
          ) : (
            <span />
          )}
          {showing && made && (
            <BehindTheScenes
              sent={made.sent}
              picture={{
                src: made.picture.dataUrl,
                pixelated: true,
                sheet: strip && {frameSize: {x: strip.cell, y: strip.cell}},
                name: made.prompt,
              }}
              story={{
                picture: {
                  src: made.picture.dataUrl,
                  crop: strip && {width: strip.cell, height: strip.cell},
                },
                prompt: made.prompt,
                kind: made.kind,
              }}
              onTellStory={setStory}
            />
          )}
        </div>
        <div className={styles.sentencePanel}>{menus.sentence}</div>
        <div className={styles.paneScroll}>{menus.chooser}</div>
        {(problem ?? keepProblem) && (
          <Typography variant="body3" className={styles.error} role="alert">
            {problem ?? keepProblem}
          </Typography>
        )}
      </section>

      {story && (
        <LearningDialog
          picture={story.picture}
          prompt={story.prompt}
          kind={story.kind}
          onDone={() => setStory(undefined)}
          onClose={() => setStory(undefined)}
        />
      )}
    </div>
  );
};

export default BuildPicture;
