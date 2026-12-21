// Plays a questions step one question at a time with quiz's question card,
// so it looks like a quiz level without quiz's attempt lifecycle. A graded
// question is checked on Next or Submit and must be answered correctly to
// move on.

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Button as MuiButton, Typography as MuiTypography} from '@mui/material';
import React, {useEffect, useRef, useState} from 'react';

import AttemptCard from '@cdo/apps/quiz/attempt/AttemptCard';
import MultiChoiceQuestionContainer from '@cdo/apps/quiz/attempt/choice/MultiChoiceQuestionContainer';

import {Answer, StepAnswers} from '../../progress';
import {OTHER_CHOICE_ID} from '../../schema/question';
import {
  FreeResponseQuestion,
  MultipleChoiceDiagnosticQuestion,
  QuestionsStep as QuestionsStepContent,
  ScaleQuestion as ScaleQuestionContent,
} from '../../types';
import {usePathwayContext} from '../PathwayContext';

import ScaleQuestion, {scaleStartValue} from './ScaleQuestion';

import styles from './stepPlayer.module.scss';

// Duration that "Correct" is shown on screen for students before
// advancing to the next question or step.
const CORRECT_ADVANCE_DELAY_MS = 700;

interface QuestionsStepProps {
  step: QuestionsStepContent;
  answers: StepAnswers;
  initialIndex?: number;
  onSaveAnswers: (questionId: number, answers: Answer[]) => void;
  onComplete: () => void;
}

const QuestionsStep: React.FunctionComponent<QuestionsStepProps> = ({
  step,
  answers,
  initialIndex = 0,
  onSaveAnswers,
  onComplete,
}) => {
  const {isReadonly} = usePathwayContext();
  const {questions} = step;
  const [index, setIndex] = useState(initialIndex);
  const question = questions[index];
  const isLastQuestion = index >= questions.length - 1;

  // MC state: last pick per question, restored from saved answers on mount.
  const [selectedChoiceIds, setSelectedChoiceIds] = useState(() => {
    const restored: {[questionId: number]: string} = {};
    for (const q of questions) {
      if (q.type !== 'MultipleChoiceQuestion') continue;
      const last = answers[q.id]?.slice(-1)[0];
      if (last) restored[q.id] = last.answerId;
    }
    return restored;
  });

  // Text per question, free response or typed in place of a choice,
  // restored from saved answers on mount.
  const [freeResponseTexts, setFreeResponseTexts] = useState(() => {
    const restored: {[questionId: number]: string} = {};
    for (const q of questions) {
      const text = answers[q.id]?.at(-1)?.text;
      if (text) restored[q.id] = text;
    }
    return restored;
  });

  // Scale value per question: the saved answer, else the authored start.
  const [scaleAnswers, setScaleAnswers] = useState(() => {
    const restored: {[questionId: number]: number | undefined} = {};
    for (const q of questions) {
      if (q.type !== 'scale') continue;
      restored[q.id] = answers[q.id]?.at(-1)?.value ?? scaleStartValue(q);
    }
    return restored;
  });

  const selectedChoiceId =
    question?.type === 'MultipleChoiceQuestion'
      ? selectedChoiceIds[question.id] ?? null
      : null;
  const otherText =
    question?.type === 'MultipleChoiceQuestion' && question.allowOther
      ? freeResponseTexts[question.id] ?? ''
      : '';
  const isOtherPicked = selectedChoiceId === OTHER_CHOICE_ID;

  const freeResponseText =
    question?.type === 'freeResponse'
      ? freeResponseTexts[question.id] ?? ''
      : '';

  const scaleValue =
    question?.type === 'scale' ? scaleAnswers[question.id] : undefined;

  const [feedback, setFeedback] = useState<'correct' | 'incorrect'>();

  const titleRef = useRef<HTMLHeadingElement>(null);
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const hasFocused = useRef(false);
  useEffect(() => {
    // The step title on mount, even when resuming mid-step, and on question 1.
    const focusTitle = !hasFocused.current || index === 0;
    hasFocused.current = true;
    (focusTitle ? titleRef : questionHeadingRef).current?.focus();
  }, [index]);

  const completedRef = useRef(false);
  const advance = () => {
    setFeedback(undefined);
    if (isLastQuestion) {
      completedRef.current = true;
      onComplete();
    } else {
      setIndex(index + 1);
    }
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useEffect(() => {
    if (feedback !== 'correct') return;
    const timer = setTimeout(
      () => advanceRef.current(),
      CORRECT_ADVANCE_DELAY_MS
    );
    return () => clearTimeout(timer);
  }, [feedback]);

  const isAdvancing = feedback === 'correct';

  const goBack = () => {
    if (isAdvancing || completedRef.current || index === 0) return;
    setFeedback(undefined);
    setIndex(index - 1);
  };

  const handleSubmit = () => {
    if (isReadonly) return;
    if (isAdvancing || completedRef.current || !question) return;

    if (question.type === 'MultipleChoiceQuestion') {
      if (!selectedChoiceId) return;
      if (isOtherPicked && !otherText.trim()) return;
      const correctChoiceId = question.correctChoiceId;
      const savedAnswers = answers[question.id] ?? [];
      const last = savedAnswers.at(-1);
      // Resubmitting the last saved pick is not a new try.
      const isNew =
        last?.answerId !== selectedChoiceId ||
        (isOtherPicked && last?.text !== otherText);
      if (isNew) {
        const answer: Answer = {
          answerId: selectedChoiceId,
          isCorrect: correctChoiceId
            ? selectedChoiceId === correctChoiceId
            : undefined,
          text: isOtherPicked ? otherText : undefined,
        };
        // Graded questions keep every try; survey questions only the last.
        onSaveAnswers(
          question.id,
          correctChoiceId ? [...savedAnswers, answer] : [answer]
        );
      }
      if (!correctChoiceId) {
        advance();
      } else {
        setFeedback(
          selectedChoiceId === correctChoiceId ? 'correct' : 'incorrect'
        );
      }
    } else if (question.type === 'freeResponse') {
      if (!freeResponseText.trim()) return;
      onSaveAnswers(question.id, [{answerId: '', text: freeResponseText}]);
      advance();
    } else if (question.type === 'scale') {
      if (scaleValue === undefined) return;
      onSaveAnswers(question.id, [{answerId: '', value: scaleValue}]);
      advance();
    }
  };

  const isDisabled = isReadonly
    ? true
    : question?.type === 'MultipleChoiceQuestion'
    ? !selectedChoiceId || (isOtherPicked && !otherText.trim())
    : question?.type === 'freeResponse'
    ? !freeResponseText.trim()
    : question?.type === 'scale'
    ? scaleValue === undefined
    : true;

  const questionLabel =
    questions.length > 1
      ? `${index + 1}/${questions.length} questions`
      : undefined;

  const renderQuestion = (
    q:
      | MultipleChoiceDiagnosticQuestion
      | FreeResponseQuestion
      | ScaleQuestionContent
  ) => {
    if (q.type === 'scale') {
      return (
        <ScaleQuestion
          key={q.id}
          headingRef={questionHeadingRef}
          question={q}
          questionLabel={questionLabel}
          value={scaleAnswers[q.id]}
          disabled={isReadonly}
          onChange={value =>
            setScaleAnswers(prev => ({...prev, [q.id]: value}))
          }
        />
      );
    }
    if (q.type === 'MultipleChoiceQuestion') {
      return (
        <MultiChoiceQuestionContainer
          key={q.id}
          headingRef={questionHeadingRef}
          question={q}
          questionLabel={questionLabel}
          selectedChoiceId={selectedChoiceId}
          onSelectChoice={choiceId => {
            setFeedback(undefined);
            setSelectedChoiceIds(prev => ({...prev, [q.id]: choiceId}));
          }}
          selectedChoiceStatus={feedback}
          other={
            q.allowOther && {
              id: OTHER_CHOICE_ID,
              placeholder: q.allowOther.placeholder,
              text: otherText,
              onChangeText: text =>
                setFreeResponseTexts(prev => ({...prev, [q.id]: text})),
            }
          }
        />
      );
    }
    if (q.type === 'freeResponse') {
      const descriptionId = `free-response-description-${q.id}`;
      return (
        <AttemptCard
          key={q.id}
          headingRef={questionHeadingRef}
          label={questionLabel}
          title={q.text}
        >
          <div className={styles.freeResponseField}>
            {q.descriptionText && (
              <MuiTypography
                variant="body2"
                fontStyle="italic"
                id={descriptionId}
              >
                {q.descriptionText}
              </MuiTypography>
            )}
            <textarea
              className={styles.freeResponseTextarea}
              value={freeResponseText}
              aria-label={q.text}
              aria-describedby={q.descriptionText ? descriptionId : undefined}
              onChange={e =>
                setFreeResponseTexts(prev => ({
                  ...prev,
                  [q.id]: e.target.value,
                }))
              }
              placeholder={q.placeholder}
            />
          </div>
        </AttemptCard>
      );
    }
  };

  return (
    <div className={styles.questionsStep}>
      <div className={styles.questionsIntro}>
        <MuiTypography variant="h2" tabIndex={-1} ref={titleRef}>
          {step.title}
        </MuiTypography>
        {step.description && (
          <MuiTypography variant="body2">{step.description}</MuiTypography>
        )}
      </div>
      {question && renderQuestion(question)}
      <div className={styles.questionsActions}>
        {index > 0 && (
          <MuiButton
            className={styles.questionsBack}
            variant="outlined"
            color="secondary"
            size="medium"
            type="button"
            startIcon={<FontAwesomeV6Icon iconName="arrow-left" />}
            aria-disabled={isAdvancing}
            onClick={goBack}
          >
            Back
          </MuiButton>
        )}
        <MuiTypography
          variant="body2"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={
            feedback === 'correct'
              ? styles.feedbackCorrect
              : styles.feedbackIncorrect
          }
        >
          {feedback === 'correct' && 'Correct!'}
          {feedback === 'incorrect' && 'Not quite. Try again.'}
        </MuiTypography>
        <MuiButton
          variant="contained"
          color="primary"
          size="medium"
          type="button"
          endIcon={
            !isLastQuestion && <FontAwesomeV6Icon iconName="arrow-right" />
          }
          disabled={isDisabled}
          // Not disabled while advancing: that would drop keyboard focus.
          aria-disabled={isAdvancing}
          onClick={handleSubmit}
        >
          {isLastQuestion ? 'Submit' : 'Next'}
        </MuiButton>
        {isReadonly && (
          <MuiButton
            variant="contained"
            color="primary"
            size="medium"
            type="button"
            endIcon={<FontAwesomeV6Icon iconName="arrow-right" />}
            onClick={advance}
          >
            Continue
          </MuiButton>
        )}
      </div>
    </div>
  );
};

export default QuestionsStep;
