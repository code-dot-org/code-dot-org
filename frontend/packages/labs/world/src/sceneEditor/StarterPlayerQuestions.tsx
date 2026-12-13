// What the player of a new starter game is asked about, a question at a
// time (specs/STARTER_OPENING_PLAN.md). Every Yes is an ability; they are
// given together at the end.

import {Typography} from '@mui/material';
import {useState, type CSSProperties} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';

import {DEMO_SIZE, demoFrames, demoUrl} from '../rules/demos';
import {STARTER_VERBS} from '../starterMode';

import styles from './sceneEditor.module.css';

export interface StarterPlayerQuestionsProps {
  questions: ReadonlyArray<{id: string; asks: string}>;
  /** The abilities answered Yes, by id, once every question is answered or put off. */
  onDone: (ids: string[]) => void;
}

export const StarterPlayerQuestions = ({
  questions,
  onDone,
}: StarterPlayerQuestionsProps) => {
  const [at, setAt] = useState(0);
  const [yes, setYes] = useState<string[]>([]);
  const question = questions[at];
  const verb = STARTER_VERBS.find(one => one.id === question.id);
  const demo = verb && demoUrl(verb.demo);
  const answer = (given: boolean) => {
    const held = given ? [...yes, question.id] : yes;
    if (at + 1 < questions.length) {
      setYes(held);
      setAt(at + 1);
    } else {
      onDone(held);
    }
  };
  return (
    <Dialog
      role="dialog"
      title={question.asks}
      description={`Question ${at + 1} of ${questions.length} about your Hero.`}
      onClose={() => onDone(yes)}
      closeLabel="Skip the rest"
      primaryButtonProps={{children: 'Yes', onClick: () => answer(true)}}
      secondaryButtonProps={{children: 'No', onClick: () => answer(false)}}
      customContent={
        <div className={styles.openingQuestion}>
          {demo && verb && (
            <span
              // Remade for each question, so its strip starts over.
              key={question.id}
              className={`${styles.verbDemo} ${styles.verbDemoPlaying}`}
              style={
                {
                  '--demo': `url(${demo})`,
                  '--frames': demoFrames(verb.demo),
                  '--demo-ratio': `${DEMO_SIZE.width} / ${DEMO_SIZE.height}`,
                } as CSSProperties
              }
              aria-hidden="true"
            />
          )}
          {verb && (
            <Typography variant="body2" component="p">
              {verb.sentence}: {verb.about}
            </Typography>
          )}
        </div>
      }
    />
  );
};
