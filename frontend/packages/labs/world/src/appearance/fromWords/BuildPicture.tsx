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

import {Button as MuiButton, Typography} from '@mui/material';
import classNames from 'classnames';
import {useEffect, useRef, useState} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {buildPicture, NoPictureError, type BuiltPicture} from './buildPicture';
import {CharacterPreview} from './CharacterPreview';
import {pickTip} from './generationTips';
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
import RatingBar from './teaching/RatingBar';
import type {Verdict} from './teaching/verdict';
import {FirstShowingOnly, PixelReveal, SparkleBurst} from './words/PixelReveal';
import SentenceReadOnly from './words/SentenceReadOnly';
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

type Mode = 'edit' | 'generating' | 'result';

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
}

export const BuildPicture = ({
  kind,
  kinds,
  onKind,
  onBuilt,
  onBack,
}: BuildPictureProps) => {
  const [step, setStep] = useState<'kind' | 'make'>(
    kinds.length > 1 ? 'kind' : 'make',
  );
  const sentence = sentenceFor(kind);
  const [choices, setChoices] = useState<Choices>({});
  const [mode, setMode] = useState<Mode>('edit');
  const [made, setMade] = useState<Made>();
  const [problem, setProblem] = useState<string>();
  const [tip, setTip] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [ratingDismissed, setRatingDismissed] = useState(false);
  const [story, setStory] = useState<LearningStory>();
  const revealed = useRef(new Set<string>());
  const asked = useRef(0);
  const pane = useRef<HTMLElement>(null);

  const show = (next?: Made) => {
    setMade(next);
    onBuilt?.(next?.picture);
  };

  const choose = (next: BuildKind) => {
    if (next !== kind) {
      setChoices({});
      show(undefined);
      setMode('edit');
      setProblem(undefined);
    }
    onKind(next);
    setStep('make');
  };

  // The control that changed the mode goes with it, so focus moves to the
  // pane; not on opening.
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) {
      firstMode.current = false;
      return;
    }
    pane.current?.focus();
  }, [mode]);

  const generating = mode === 'generating';
  const menus = useWordMenus({
    sentence,
    choices,
    onChange: setChoices,
    disabled: generating,
    lead: LEAD,
  });
  const complete = isComplete(sentence, choices);

  const generate = async () => {
    const ask = ++asked.current;
    const same =
      made?.kind === kind &&
      JSON.stringify(made.choices) === JSON.stringify(choices);
    setMode('generating');
    setProblem(undefined);
    setTip(previous => pickTip(previous));
    try {
      const picture = await buildPicture(
        kind,
        choices,
        same ? made?.picture.variant : undefined,
      );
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
      setVerdict(null);
      setRatingDismissed(false);
      setMode('result');
    } catch (error) {
      if (ask !== asked.current) {
        return;
      }
      setProblem(
        error instanceof NoPictureError
          ? 'No picture was made for those words. Try other words.'
          : 'The picture could not be fetched. Check the connection and try again.',
      );
      setMode(made ? 'result' : 'edit');
    }
  };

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

  const showing = mode === 'result' && made;
  const picture = made?.picture;
  const strip = picture?.cell !== undefined ? {cell: picture.cell} : undefined;

  return (
    <div className={styles.scene}>
      <div className={styles.srOnly} role="status">
        {generating
          ? 'Making your picture…'
          : showing
            ? 'Your picture is ready.'
            : ''}
      </div>
      <div className={styles.frameColumn}>
        <div
          className={classNames(
            styles.frame,
            showing && picture && styles.frameFilled,
          )}
        >
          {generating ? (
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
              {!ratingDismissed && (
                <RatingBar
                  verdict={verdict}
                  onJudge={setVerdict}
                  onReasons={() => undefined}
                  onDismiss={() => setRatingDismissed(true)}
                />
              )}
            </>
          ) : null}
          {generating && tip && (
            <p className={styles.frameTip}>
              <FontAwesomeV6Icon
                iconName="lightbulb"
                className={styles.frameTipIcon}
                aria-hidden
              />
              {tip}
            </p>
          )}
        </div>
      </div>

      <section
        ref={pane}
        tabIndex={-1}
        className={styles.pane}
        aria-label="Make your picture"
      >
        <div className={styles.paneHeader}>
          {kinds.length > 1 ? (
            <MuiButton
              variant="text"
              color="secondary"
              size="small"
              disabled={generating}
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
        <div className={styles.sentencePanel}>
          {generating ? (
            <SentenceReadOnly sentence={sentence} choices={choices} />
          ) : (
            menus.sentence
          )}
        </div>
        {!generating && (
          <div className={styles.paneScroll}>{menus.chooser}</div>
        )}
        {problem && (
          <Typography variant="body3" className={styles.error} role="alert">
            {problem}
          </Typography>
        )}
        <div className={styles.paneBottom}>
          <MuiButton
            variant={made ? 'outlined' : 'contained'}
            color="primary"
            startIcon={
              <FontAwesomeV6Icon iconName="sparkles" iconStyle="solid" />
            }
            disabled={!complete || generating}
            onClick={() => void generate()}
          >
            {generating ? 'Generating…' : made ? 'Regenerate' : 'Generate'}
          </MuiButton>
        </div>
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
