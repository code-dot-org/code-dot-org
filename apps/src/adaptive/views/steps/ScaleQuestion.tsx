import Slider from '@code-dot-org/component-library/slider';
import {Typography as MuiTypography} from '@mui/material';
import classNames from 'classnames';
import React from 'react';

import AttemptCard from '@cdo/apps/quiz/attempt/AttemptCard';

import {scaleValues} from '../../schema/question';
import {ScaleQuestion as ScaleQuestionContent} from '../../types';

import styles from './stepPlayer.module.scss';

// Tab, which focuses the slider, must not choose a value.
const MOVE_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

export function scaleStartValue(
  question: ScaleQuestionContent
): number | undefined {
  const values = scaleValues(question);
  switch (question.start ?? 'none') {
    case 'min':
      return values[0];
    case 'mid':
      return values[Math.floor((values.length - 1) / 2)];
    case 'high':
      return values[values.length - 1];
    default:
      return undefined;
  }
}

interface ScaleQuestionProps {
  question: ScaleQuestionContent;
  questionLabel?: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  value: number | undefined;
  disabled: boolean;
  onChange: (value: number) => void;
}

const ScaleQuestion: React.FunctionComponent<ScaleQuestionProps> = ({
  question,
  questionLabel,
  headingRef,
  value,
  disabled,
  onChange,
}) => {
  const values = scaleValues(question);
  const min = values[0];
  const max = values[values.length - 1];
  const numberLabels = question.numberLabels ?? 'none';
  const numbered =
    numberLabels === 'all' ? values : numberLabels === 'ends' ? [min, max] : [];
  const descriptionId = `scale-description-${question.id}`;
  const endLabelsId = `scale-end-labels-${question.id}`;

  const valueText =
    value === undefined
      ? 'No value chosen'
      : value === min
      ? `${value}, ${question.lowLabel}`
      : value === max
      ? `${value}, ${question.highLabel}`
      : `${value}`;

  const choose = (raw: string) => {
    if (!disabled) onChange(Number(raw));
  };

  return (
    <AttemptCard
      headingRef={headingRef}
      label={questionLabel}
      title={question.text}
    >
      <div className={styles.scaleField}>
        {question.descriptionText && (
          <MuiTypography variant="body2" fontStyle="italic" id={descriptionId}>
            {question.descriptionText}
          </MuiTypography>
        )}
        {numbered.length > 0 && (
          // The slider's aria-valuetext already speaks the number.
          <div className={styles.scaleNumbers} aria-hidden="true">
            {numbered.map(position => (
              <MuiTypography
                key={position}
                variant="body3"
                className={styles.scaleNumber}
                style={
                  {
                    '--scale-fraction': (position - min) / (max - min),
                  } as React.CSSProperties
                }
              >
                {position}
              </MuiTypography>
            ))}
          </div>
        )}
        <div className={styles.scaleTrack}>
          <Slider
            name={`scale-question-${question.id}`}
            className={classNames(
              styles.scaleSlider,
              value === undefined && styles.scaleUnset
            )}
            color="brand"
            hideValue
            minValue={min}
            maxValue={max}
            step={question.step ?? 1}
            value={value ?? min}
            disabled={disabled}
            onChange={event => choose(event.target.value)}
            // No change fires at the value already shown, e.g. a click at min.
            onPointerUp={event => choose(event.currentTarget.value)}
            onKeyUp={event => {
              if (MOVE_KEYS.has(event.key)) choose(event.currentTarget.value);
            }}
            aria-label={question.text}
            // The slider points this at a label it renders only with `label`.
            aria-labelledby={undefined}
            aria-describedby={
              question.descriptionText
                ? `${descriptionId} ${endLabelsId}`
                : endLabelsId
            }
            aria-valuetext={valueText}
          />
          {question.showTicks && (
            <div className={styles.scaleTicks} aria-hidden="true">
              {values.map(tick => (
                <span
                  key={tick}
                  className={styles.scaleTick}
                  style={
                    {
                      '--scale-fraction': (tick - min) / (max - min),
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>
        <div className={styles.scaleEndLabels} id={endLabelsId}>
          <MuiTypography variant="body3">{question.lowLabel}</MuiTypography>
          <MuiTypography variant="body3">{question.highLabel}</MuiTypography>
        </div>
      </div>
    </AttemptCard>
  );
};

export default ScaleQuestion;
