import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import '@testing-library/jest-dom';
import React, {useState} from 'react';

import {Answer, StepAnswers} from '@cdo/apps/adaptive/progress';
import {
  FreeResponseQuestion,
  MultipleChoiceDiagnosticQuestion,
  QuestionsStep as Step,
  ScaleQuestion,
} from '@cdo/apps/adaptive/types';
import QuestionsStep from '@cdo/apps/adaptive/views/steps/QuestionsStep';

let mockIsReadonly = false;
jest.mock('@cdo/apps/adaptive/views/PathwayContext', () => ({
  usePathwayContext: () => ({isReadonly: mockIsReadonly}),
}));

const frQuestion = (
  id: number,
  text: string,
  placeholder?: string
): FreeResponseQuestion => ({
  id,
  type: 'freeResponse',
  text,
  placeholder,
});

const question = (
  id: number,
  questionTitle: string
): MultipleChoiceDiagnosticQuestion => ({
  id,
  type: 'MultipleChoiceQuestion',
  questionName: `q${id}`,
  questionTitle,
  choices: [
    {id: 'a', text: `Yes ${id}`},
    {id: 'b', text: `No ${id}`},
  ],
});

const step: Step = {
  id: 'survey',
  title: 'Quick questions',
  description: 'Tell us about yourself.',
  kind: 'questions',
  questions: [question(1, 'First question')],
};

const gradedStep: Step = {
  ...step,
  questions: [{...question(1, 'Graded question'), correctChoiceId: 'a'}],
};

const twoQuestionStep: Step = {
  ...step,
  questions: [
    {...question(1, 'First question'), correctChoiceId: 'a'},
    question(2, 'Second question'),
  ],
};

const freeResponseStep: Step = {
  id: 'reflect',
  title: 'Reflection',
  kind: 'questions',
  questions: [frQuestion(1, 'What did you learn?', 'Type here...')],
};

const scaleStep = (fields: Partial<ScaleQuestion> = {}): Step => ({
  id: 'rate',
  title: 'Rate yourself',
  kind: 'questions',
  questions: [
    {
      id: 1,
      type: 'scale',
      text: 'How sure are you?',
      min: 1,
      max: 5,
      lowLabel: 'Not sure',
      highLabel: 'Very sure',
      ...fields,
    },
  ],
});

const mixedStep: Step = {
  ...step,
  questions: [
    question(1, 'First question'),
    frQuestion(2, 'What did you learn?'),
  ],
};

// Holds answers as PathwayApp does, so selections feed back in.
function renderStep(
  initial: StepAnswers = {},
  content: Step = step,
  isReadonly = false,
  initialIndex?: number
) {
  mockIsReadonly = isReadonly;
  const onComplete = jest.fn();
  const saved: [number, Answer[]][] = [];
  const Host = () => {
    const [answers, setAnswers] = useState(initial);
    return (
      <QuestionsStep
        step={content}
        answers={answers}
        initialIndex={initialIndex}
        onSaveAnswers={(questionId, list) => {
          saved.push([questionId, list]);
          setAnswers(prev => ({...prev, [questionId]: list}));
        }}
        onComplete={onComplete}
      />
    );
  };
  render(<Host />);
  return {onComplete, saved};
}

describe('QuestionsStep', () => {
  it('shows the title card and the question', () => {
    renderStep();
    expect(screen.getByText('Quick questions')).toBeInTheDocument();
    expect(screen.getByText('Tell us about yourself.')).toBeInTheDocument();
    expect(screen.getByText('First question')).toBeInTheDocument();
  });

  it('shows no question count for a lone question', () => {
    renderStep();
    expect(screen.queryByText(/\d+\/\d+ questions/)).not.toBeInTheDocument();
  });

  it('saves a survey answer on Submit, replacing the last one', () => {
    const {saved} = renderStep({1: [{answerId: 'a'}]});
    fireEvent.click(screen.getByRole('radio', {name: /No 1/}));
    expect(saved).toEqual([]);
    expect(screen.getByRole('radio', {name: /No 1/})).toBeChecked();

    fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
    expect(saved).toEqual([[1, [{answerId: 'b'}]]]);
  });

  it('restores the latest saved pick', () => {
    renderStep({
      1: [{answerId: 'b'}, {answerId: 'a'}],
    });
    expect(screen.getByRole('radio', {name: /Yes 1/})).toBeChecked();
  });

  it('enables Submit once the question is answered', () => {
    const {onComplete} = renderStep();
    const submitButton = screen.getByRole('button', {name: 'Submit'});
    expect(submitButton).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  describe('with several questions', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('shows them one at a time with a count', () => {
      const {onComplete} = renderStep({}, twoQuestionStep);
      expect(screen.getByText('1/2 questions')).toBeInTheDocument();
      expect(screen.queryByText('Second question')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: /Next/}));
      act(() => {
        jest.runAllTimers();
      });
      expect(screen.getByText('2/2 questions')).toBeInTheDocument();
      expect(screen.getByText('Second question')).toBeInTheDocument();
      expect(onComplete).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('radio', {name: /No 2/}));
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    const toSecondQuestion = () => {
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: /Next/}));
      act(() => {
        jest.runAllTimers();
      });
    };

    it('shows Back only after the first question', () => {
      renderStep({}, twoQuestionStep);
      expect(
        screen.queryByRole('button', {name: /Back/})
      ).not.toBeInTheDocument();
      toSecondQuestion();
      expect(screen.getByRole('button', {name: /Back/})).toBeInTheDocument();
    });

    it('goes back to the previous question with its pick kept', () => {
      renderStep({}, twoQuestionStep);
      toSecondQuestion();
      fireEvent.click(screen.getByRole('radio', {name: /No 2/}));
      fireEvent.click(screen.getByRole('button', {name: /Back/}));
      expect(screen.getByText('1/2 questions')).toBeInTheDocument();
      expect(screen.getByRole('radio', {name: /Yes 1/})).toBeChecked();
      expect(screen.queryByText('Correct!')).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', {name: 'Quick questions'})
      ).toHaveFocus();

      toSecondQuestion();
      expect(screen.getByRole('radio', {name: /No 2/})).toBeChecked();
    });

    it('does not resave an unchanged answer after going back', () => {
      const {saved} = renderStep({}, twoQuestionStep);
      toSecondQuestion();
      fireEvent.click(screen.getByRole('button', {name: /Back/}));
      toSecondQuestion();
      expect(saved).toEqual([[1, [{answerId: 'a', isCorrect: true}]]]);
    });

    it('ignores Back during the Correct! pause', () => {
      renderStep(
        {},
        {
          ...twoQuestionStep,
          questions: [
            question(1, 'First question'),
            {...question(2, 'Second question'), correctChoiceId: 'a'},
          ],
        }
      );
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: /Next/}));
      fireEvent.click(screen.getByRole('radio', {name: /Yes 2/}));
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      const back = screen.getByRole('button', {name: /Back/});
      expect(back).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(back);
      expect(screen.getByText('2/2 questions')).toBeInTheDocument();
    });

    it('focuses the step title on the first question', () => {
      renderStep({}, twoQuestionStep);
      expect(
        screen.getByRole('heading', {name: 'Quick questions'})
      ).toHaveFocus();
    });

    it("focuses each later question's heading once it is reached", () => {
      renderStep({}, twoQuestionStep);
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: /Next/}));
      act(() => {
        jest.runAllTimers();
      });
      expect(
        screen.getByRole('heading', {name: 'Second question'})
      ).toHaveFocus();
    });

    describe('resumed at a later question', () => {
      const resumed = () =>
        renderStep(
          {1: [{answerId: 'a', isCorrect: true}]},
          twoQuestionStep,
          false,
          1
        );

      it('starts there, with the step title focused', () => {
        resumed();
        expect(screen.getByText('2/2 questions')).toBeInTheDocument();
        expect(screen.getByText('Second question')).toBeInTheDocument();
        expect(
          screen.getByRole('heading', {name: 'Quick questions'})
        ).toHaveFocus();
      });

      it('goes back to the earlier answer', () => {
        resumed();
        fireEvent.click(screen.getByRole('button', {name: /Back/}));
        expect(screen.getByText('1/2 questions')).toBeInTheDocument();
        expect(screen.getByRole('radio', {name: /Yes 1/})).toBeChecked();
      });

      it('completes the step from there', () => {
        const {onComplete, saved} = resumed();
        fireEvent.click(screen.getByRole('radio', {name: /No 2/}));
        fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
        expect(saved).toEqual([[2, [{answerId: 'b'}]]]);
        expect(onComplete).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('with a graded question', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('keeps a wrong answer on screen until it is corrected', () => {
      const {onComplete} = renderStep({}, gradedStep);
      fireEvent.click(screen.getByRole('radio', {name: /No 1/}));
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(screen.getByText('Not quite. Try again.')).toBeInTheDocument();
      expect(screen.getByText('Incorrect')).toBeInTheDocument();
      act(() => {
        jest.runAllTimers();
      });
      expect(onComplete).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      expect(
        screen.queryByText('Not quite. Try again.')
      ).not.toBeInTheDocument();
    });

    it('shows Correct! and then completes the step', () => {
      const {onComplete, saved} = renderStep({}, gradedStep);
      fireEvent.click(screen.getByRole('radio', {name: /No 1/}));
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(screen.getByText('Correct!')).toBeInTheDocument();
      // Still focusable, so keyboard focus is not lost during the pause.
      const submitButton = screen.getByRole('button', {name: 'Submit'});
      expect(submitButton).toBeEnabled();
      expect(submitButton).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(submitButton);
      expect(onComplete).not.toHaveBeenCalled();

      act(() => {
        jest.runAllTimers();
      });
      expect(onComplete).toHaveBeenCalledTimes(1);
      const wrong = {answerId: 'b', isCorrect: false};
      const right = {answerId: 'a', isCorrect: true};
      expect(saved).toEqual([
        [1, [wrong]],
        [1, [wrong, right]],
      ]);
    });
  });

  describe('with a question that allows a typed answer', () => {
    const otherStep: Step = {
      ...step,
      questions: [
        {
          ...question(1, 'What are you into?'),
          allowOther: {placeholder: 'Or type your own'},
        },
      ],
    };
    const typed = () => screen.getByRole('textbox', {name: 'Or type your own'});

    it('offers an Other option after the choices', () => {
      renderStep({}, otherStep);
      expect(screen.getByRole('radio', {name: /Other/})).toBeInTheDocument();
      expect(typed()).toBeInTheDocument();
    });

    it('picks Other when the student types, and saves the text under the other id', () => {
      const {saved, onComplete} = renderStep({}, otherStep);
      fireEvent.change(typed(), {target: {value: 'Rockets'}});
      expect(screen.getByRole('radio', {name: /Other/})).toBeChecked();

      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(saved).toEqual([[1, [{answerId: 'other', text: 'Rockets'}]]]);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('keeps Submit disabled while Other is picked with nothing typed', () => {
      renderStep({}, otherStep);
      fireEvent.click(screen.getByRole('radio', {name: /Other/}));
      expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
      fireEvent.change(typed(), {target: {value: '  '}});
      expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
    });

    it('restores a typed answer, which resubmitted is not a new save', () => {
      const {saved, onComplete} = renderStep(
        {1: [{answerId: 'other', text: 'Rockets'}]},
        otherStep
      );
      expect(screen.getByRole('radio', {name: /Other/})).toBeChecked();
      expect(typed()).toHaveValue('Rockets');

      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(saved).toEqual([]);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('saves a changed typed answer as new', () => {
      const {saved} = renderStep(
        {1: [{answerId: 'other', text: 'Rockets'}]},
        otherStep
      );
      fireEvent.change(typed(), {target: {value: 'Rockets and robots'}});
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(saved).toEqual([
        [1, [{answerId: 'other', text: 'Rockets and robots'}]],
      ]);
    });

    it('saves a picked choice without the typed text', () => {
      const {saved} = renderStep({}, otherStep);
      fireEvent.change(typed(), {target: {value: 'Rockets'}});
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(saved).toEqual([[1, [{answerId: 'a'}]]]);
    });
  });

  describe('with a free response question', () => {
    it('renders a textarea with the configured placeholder', () => {
      renderStep({}, freeResponseStep);
      expect(screen.getByRole('textbox')).toHaveAttribute(
        'placeholder',
        'Type here...'
      );
    });

    it('shows descriptionText above the textarea and describes it', () => {
      renderStep(
        {},
        {
          ...freeResponseStep,
          questions: [
            {
              ...frQuestion(1, 'Reflect'),
              descriptionText: 'Any idea counts.',
            },
          ],
        }
      );
      expect(screen.getByRole('textbox')).toHaveAccessibleDescription(
        'Any idea counts.'
      );
    });

    it('disables Submit when the textarea is empty', () => {
      renderStep({}, freeResponseStep);
      expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
    });

    it('enables Submit once text is entered', () => {
      renderStep({}, freeResponseStep);
      fireEvent.change(screen.getByRole('textbox'), {
        target: {value: 'Some reflection.'},
      });
      expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
    });

    it('saves the answer and completes the step on submit', () => {
      const {onComplete, saved} = renderStep({}, freeResponseStep);
      fireEvent.change(screen.getByRole('textbox'), {
        target: {value: 'My answer.'},
      });
      fireEvent.click(screen.getByRole('button', {name: 'Submit'}));
      expect(saved).toEqual([[1, [{answerId: '', text: 'My answer.'}]]]);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('restores a saved response from answers', () => {
      renderStep(
        {1: [{answerId: '', text: 'Previous answer.'}]},
        freeResponseStep
      );
      expect(screen.getByRole('textbox')).toHaveValue('Previous answer.');
      expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled();
    });

    it('shows no question count for a lone free response question', () => {
      renderStep({}, freeResponseStep);
      expect(screen.queryByText(/\d+\/\d+ questions/)).not.toBeInTheDocument();
    });
  });

  describe('with a scale question', () => {
    const slider = () =>
      screen.getByRole('slider', {name: 'How sure are you?'});
    const submit = () => screen.getByRole('button', {name: 'Submit'});

    it('describes the slider with the description and both end labels', () => {
      renderStep({}, scaleStep({descriptionText: 'No wrong answer.'}));
      expect(slider()).toHaveAccessibleDescription(
        /No wrong answer\..*Not sure.*Very sure/
      );
    });

    it('starts with no value and Submit disabled', () => {
      renderStep({}, scaleStep());
      expect(slider()).toHaveAttribute('aria-valuetext', 'No value chosen');
      expect(submit()).toBeDisabled();
    });

    it('saves the chosen value and completes the step on submit', () => {
      const {onComplete, saved} = renderStep({}, scaleStep());
      fireEvent.change(slider(), {target: {value: '4'}});
      expect(slider()).toHaveAttribute('aria-valuetext', '4');
      fireEvent.click(submit());
      expect(saved).toEqual([[1, [{answerId: '', value: 4}]]]);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('chooses the shown value on a key that moves the slider, not on Tab', () => {
      renderStep({}, scaleStep());
      fireEvent.keyUp(slider(), {key: 'Tab'});
      expect(submit()).toBeDisabled();
      fireEvent.keyUp(slider(), {key: 'Home'});
      expect(slider()).toHaveAttribute('aria-valuetext', '1, Not sure');
      expect(submit()).toBeEnabled();
    });

    it('starts where the author says, and submits that value untouched', () => {
      const {saved} = renderStep({}, scaleStep({start: 'high'}));
      expect(slider()).toHaveAttribute('aria-valuetext', '5, Very sure');
      fireEvent.click(submit());
      expect(saved).toEqual([[1, [{answerId: '', value: 5}]]]);
    });

    it('starts mid-scale on the lower middle position when there are two', () => {
      renderStep({}, scaleStep({max: 4, start: 'mid'}));
      expect(slider()).toHaveAttribute('aria-valuetext', '2');
    });

    it('restores a saved value over the authored start', () => {
      renderStep({1: [{answerId: '', value: 2}]}, scaleStep({start: 'high'}));
      expect(slider()).toHaveAttribute('aria-valuetext', '2');
      expect(submit()).toBeEnabled();
    });

    it("disables the slider while a teacher views the student's answer", () => {
      const {saved} = renderStep(
        {1: [{answerId: '', value: 3}]},
        scaleStep(),
        true
      );
      expect(slider()).toBeDisabled();
      expect(slider()).toHaveAttribute('aria-valuetext', '3');
      expect(submit()).toBeDisabled();
      expect(saved).toEqual([]);
    });

    it('shows numbers above the track as numberLabels says, none by default', () => {
      const numbers = () =>
        ['1', '2', '3', '4', '5'].filter(n => screen.queryByText(n));
      renderStep({}, scaleStep());
      expect(numbers()).toEqual([]);
      cleanup();
      renderStep({}, scaleStep({numberLabels: 'ends'}));
      expect(numbers()).toEqual(['1', '5']);
      cleanup();
      renderStep({}, scaleStep({numberLabels: 'all'}));
      expect(numbers()).toEqual(['1', '2', '3', '4', '5']);
    });
  });

  describe('with mixed question types', () => {
    it('shows a question count across all question types', () => {
      renderStep({}, mixedStep);
      expect(screen.getByText('1/2 questions')).toBeInTheDocument();
    });

    it('advances from MC to FR question', () => {
      renderStep({}, mixedStep);
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      fireEvent.click(screen.getByRole('button', {name: /Next/}));
      expect(screen.getByRole('textbox')).toBeInTheDocument();
      expect(screen.getByText('2/2 questions')).toBeInTheDocument();
    });
  });

  describe('while a teacher views a student', () => {
    it("shows the student's answer with Submit disabled, and saves nothing", () => {
      const {saved} = renderStep(
        {1: [{answerId: '', text: 'Their answer.'}]},
        freeResponseStep,
        true
      );

      expect(screen.getByRole('textbox')).toHaveValue('Their answer.');
      expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
      expect(saved).toEqual([]);
    });

    it('pages through the questions with Continue, then completes the step', () => {
      const {onComplete, saved} = renderStep({}, mixedStep, true);
      fireEvent.click(screen.getByRole('radio', {name: /Yes 1/}));
      expect(screen.getByRole('button', {name: /Next/})).toBeDisabled();

      fireEvent.click(screen.getByRole('button', {name: /Continue/}));
      expect(screen.getByText('2/2 questions')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', {name: /Continue/}));

      expect(onComplete).toHaveBeenCalled();
      expect(saved).toEqual([]);
    });

    it('offers no Continue to the student', () => {
      renderStep({}, mixedStep);
      expect(
        screen.queryByRole('button', {name: /Continue/})
      ).not.toBeInTheDocument();
    });
  });
});
