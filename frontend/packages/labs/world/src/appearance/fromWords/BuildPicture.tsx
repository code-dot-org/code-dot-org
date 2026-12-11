// Building a picture from word chips: a view of its own, as describing one is
// (`generate/DescribePicture`), and beside it rather than instead of it.
//
// NOTHING IS DRAWN WHILE THE LEARNER WAITS. Every picture these sentences can
// make was drawn ahead of time by an image model, eight for each filling, and
// published (`fromWords/imageCache`). So this asks no service, needs no key and
// works wherever the bucket can be reached, which is everywhere. It does not
// pretend otherwise: there is no wait put on for show, and "How was this
// made?" says that the picture was drawn earlier, from words it shows.
//
// WHAT IT TEACHES is what Quest Builder's "Behind the scenes" teaches: the
// chips are a few words of a much longer prompt, the model filled in what was
// not said, and asking again gives another picture for the same words.

import {Button as MuiButton, Typography} from '@mui/material';
import {useEffect, useRef, useState} from 'react';

import SegmentedButtons from '@code-dot-org/component-library/segmentedButtons';

import {buildPicture, NoPictureError, type BuiltPicture} from './buildPicture';
import styles from './buildPicture.module.css';
import {pickTip} from './generationTips';
import {
  characterPrompt,
  picturePrompt,
  POSE_MARK,
  posedFrames,
  posePrompt,
} from './prompts';
import {
  chosenBodyPlan,
  isComplete,
  promptText,
  sentenceFor,
  type BuildKind,
  type Choices,
} from './sentences';
import {useWordMenus} from './words/WordMenus';

/** What each kind is called, and what it is for. */
const SAID: Record<BuildKind, {name: string; what: string}> = {
  character: {name: 'Character', what: 'Someone who moves: five frames'},
  object: {name: 'Object', what: 'A thing to pick up or bump into'},
  block: {name: 'Block', what: 'Ground to stand on, one tile'},
  place: {name: 'Place', what: 'A backdrop behind everything'},
};

/** Pose names as a learner reads them. */
const POSE_SAID: Record<string, string> = {
  idling: 'standing still',
  walking: 'walking',
  jumping: 'jumping up',
  landing: 'coming down',
};

export interface BuildPictureProps {
  kind: BuildKind;
  /** The kinds to offer; one alone asks nothing. */
  kinds: readonly BuildKind[];
  onKind: (kind: BuildKind) => void;
  /** Said whenever what is built changes, so the host's confirm can keep it. */
  onBuilt?: (picture?: BuiltPicture) => void;
  onBack?: () => void;
  /** Write it, and answer with its file name; nothing when the write refused. */
  onKeep: (picture: BuiltPicture) => Promise<string | undefined>;
  onKept?: (fileName: string, picture: BuiltPicture) => void;
}

export const BuildPicture = ({
  kind,
  kinds,
  onKind,
  onBuilt,
  onBack,
  onKeep,
  onKept,
}: BuildPictureProps) => {
  const sentence = sentenceFor(kind);
  const [choices, setChoices] = useState<Choices>({});
  const [built, setBuilt] = useState<BuiltPicture>();
  const [making, setMaking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [tip, setTip] = useState<string>();
  // What the picture on show was built from, which the chips may have left.
  const [madeFrom, setMadeFrom] = useState<{
    choices: Choices;
    kind: BuildKind;
  }>();
  const asked = useRef(0);

  const show = (picture?: BuiltPicture) => {
    setBuilt(picture);
    onBuilt?.(picture);
  };

  // Another kind is another sentence, so its words start over.
  useEffect(() => {
    setChoices({});
    setProblem(undefined);
    show(undefined);
    setMadeFrom(undefined);
  }, [kind]);

  const words = useWordMenus({
    sentence,
    choices,
    onChange: setChoices,
    disabled: making,
    lead: 'Make',
  });

  const complete = isComplete(sentence, choices);
  const same =
    madeFrom?.kind === kind &&
    JSON.stringify(madeFrom.choices) === JSON.stringify(choices);

  const make = async () => {
    const ask = ++asked.current;
    setMaking(true);
    setProblem(undefined);
    try {
      const picture = await buildPicture(
        kind,
        choices,
        same ? built?.variant : undefined,
      );
      if (ask !== asked.current) {
        return;
      }
      show(picture);
      setMadeFrom({choices, kind});
      setTip(previous => pickTip(previous));
    } catch (error) {
      if (ask !== asked.current) {
        return;
      }
      setProblem(
        error instanceof NoPictureError
          ? 'No picture was made for those words. Try other words.'
          : 'The picture could not be fetched. Check the connection and try again.',
      );
    } finally {
      if (ask === asked.current) {
        setMaking(false);
      }
    }
  };

  const keep = async () => {
    if (!built) {
      return;
    }
    const file = await onKeep(built);
    if (file) {
      onKept?.(file, built);
    } else {
      setProblem('The picture could not be kept. Try again.');
    }
  };

  const said =
    madeFrom && promptText(sentenceFor(madeFrom.kind), madeFrom.choices);
  const sent =
    madeFrom &&
    promptText(sentenceFor(madeFrom.kind), madeFrom.choices, {
      modelFacing: true,
    });

  return (
    <div className={styles.panel}>
      {kinds.length > 1 && (
        <div className={styles.field} aria-label="What it is">
          <Typography variant="body4">What is it?</Typography>
          <SegmentedButtons
            size="s"
            selectedButtonValue={kind}
            onChange={value => onKind(value as BuildKind)}
            buttons={kinds.map(one => ({value: one, label: SAID[one].name}))}
          />
          <Typography variant="body4" className={styles.what}>
            {SAID[kind].what}
          </Typography>
        </div>
      )}

      <div className={styles.words}>
        {words.sentence}
        {words.chooser}
      </div>

      <div className={styles.actions}>
        <MuiButton
          variant="outlined"
          color="secondary"
          className={styles.make}
          disabled={!complete || making}
          onClick={() => void make()}
        >
          <Typography component="span" variant="body3" color="inherit">
            {making ? 'Fetching…' : same ? 'Another one' : 'Make it'}
          </Typography>
        </MuiButton>
        {built && (
          <MuiButton
            variant="contained"
            color="secondary"
            className={styles.make}
            onClick={() => void keep()}
          >
            <Typography component="span" variant="body3" color="inherit">
              Keep this one
            </Typography>
          </MuiButton>
        )}
        {onBack && (
          <MuiButton
            variant="text"
            color="secondary"
            size="small"
            className={styles.back}
            onClick={onBack}
          >
            <Typography component="span" variant="body4" color="inherit">
              Choose a picture instead
            </Typography>
          </MuiButton>
        )}
      </div>

      {problem && (
        <Typography variant="body4" className={styles.problem} role="alert">
          {problem}
        </Typography>
      )}

      <div className={styles.preview}>
        {built ? (
          <Built picture={built} words={said ?? ''} />
        ) : (
          <Typography variant="body4" className={styles.nothing}>
            {complete
              ? 'Press Make it to see the picture.'
              : 'Choose the words, and the picture will show here.'}
          </Typography>
        )}
      </div>

      {built && madeFrom && said && sent && (
        <details className={styles.made}>
          <summary>
            <Typography component="span" variant="body3">
              How was this made?
            </Typography>
          </summary>
          <Typography variant="body3" component="p">
            An AI image model drew this picture earlier, from your words. It
            drew eight pictures for every set of words, and Another one shows
            you a different one. Nothing was drawn just now.
          </Typography>
          <Typography variant="body3" component="p">
            Your words: <strong>{said}.</strong>
          </Typography>
          {sent !== said && (
            <Typography variant="body3" component="p">
              The model was told <strong>{sent}</strong>. That is a detail you
              did not choose, added so the picture comes out the way most people
              picture it.
            </Typography>
          )}
          <Typography variant="body3" component="p">
            The model was sent much more than your words:
          </Typography>
          <blockquote className={styles.prompt}>
            {madeFrom.kind === 'character'
              ? characterPrompt(
                  sent,
                  chosenBodyPlan(sentenceFor('character'), madeFrom.choices),
                )
              : picturePrompt(sent, madeFrom.kind)}
          </blockquote>
          {madeFrom.kind === 'character' && (
            <>
              <Typography variant="body3" component="p">
                Then it drew the same character four more times, each time
                handed the first picture and these words, with {POSE_MARK}{' '}
                changed to the pose:
              </Typography>
              <blockquote className={styles.prompt}>
                {posePrompt(sent)}
              </blockquote>
              <ul className={styles.poses}>
                {posedFrames(
                  chosenBodyPlan(sentenceFor('character'), madeFrom.choices),
                ).map(frame => (
                  <li key={frame.label}>
                    <Typography variant="body4" component="span">
                      <strong>{POSE_SAID[frame.label]}:</strong> {frame.pose}
                    </Typography>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Typography variant="body3" component="p">
            The model drew on a flat colour, and the lab took that colour away
            and shrank the picture to its own pixels.
          </Typography>
          {tip && (
            <Typography variant="body3" component="p" className={styles.tip}>
              {tip}
            </Typography>
          )}
        </details>
      )}
    </div>
  );
};

/** The picture big; a character standing, with its frames under it. */
const Built = ({picture, words}: {picture: BuiltPicture; words: string}) => {
  if (picture.cell === undefined || picture.height === undefined) {
    return <img src={picture.dataUrl} alt={words} className={styles.pixels} />;
  }
  const frames = Math.round((picture.width ?? picture.cell) / picture.cell);
  const standing = picture.standing ?? 0;
  return (
    <div className={styles.character}>
      <div
        className={`${styles.pixels} ${styles.standing}`}
        role="img"
        aria-label={words}
        style={{
          backgroundImage: `url(${picture.dataUrl})`,
          backgroundSize: `${frames * 100}% 100%`,
          backgroundPosition: `${(standing / Math.max(1, frames - 1)) * 100}% 0`,
        }}
      />
      <img
        src={picture.dataUrl}
        alt={`${words}, all ${frames} frames`}
        className={`${styles.pixels} ${styles.strip}`}
      />
    </div>
  );
};

export default BuildPicture;
