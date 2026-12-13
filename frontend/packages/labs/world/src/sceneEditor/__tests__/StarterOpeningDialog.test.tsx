// A new starter game's first questions (specs/STARTER_OPENING_PLAN.md).

import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {OPENING_QUESTIONS} from '../starterOpening';
import {StarterOpeningDialog} from '../StarterOpeningDialog';
import {StarterPlayerQuestions} from '../StarterPlayerQuestions';

describe('the kind of game', () => {
  const show = () => {
    const props = {onAccept: vi.fn(), onSkip: vi.fn(), onClose: vi.fn()};
    render(<StarterOpeningDialog {...props} />);
    return props;
  };

  it('is shown when chosen, and not accepted until asked', async () => {
    const props = show();
    const make = screen.getByRole('button', {name: 'Make my game'});
    expect(make).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', {name: 'Turn-based'}));
    expect(screen.getByRole('radio', {name: 'Turn-based'})).toBeChecked();
    expect(screen.getByText('Gives you time to plan')).toBeInTheDocument();
    expect(props.onAccept).not.toHaveBeenCalled();
    await userEvent.click(make);
    expect(props.onAccept).toHaveBeenCalledWith('turn-based');
  });

  it('can be skipped', async () => {
    const props = show();
    await userEvent.click(screen.getByRole('button', {name: 'Skip'}));
    expect(props.onSkip).toHaveBeenCalled();
    expect(props.onAccept).not.toHaveBeenCalled();
  });
});

describe('the questions about the player', () => {
  it('give every ability answered Yes, at the end', async () => {
    const onDone = vi.fn();
    render(
      <StarterPlayerQuestions
        questions={OPENING_QUESTIONS.side}
        onDone={onDone}
      />,
    );
    for (const answer of ['Yes', 'No', 'No', 'Yes']) {
      expect(onDone).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', {name: answer}));
    }
    expect(onDone).toHaveBeenCalledWith(['collects', 'stomps']);
  });

  it('give what was answered when the rest is skipped', async () => {
    const onDone = vi.fn();
    render(
      <StarterPlayerQuestions
        questions={OPENING_QUESTIONS['top-down']}
        onDone={onDone}
      />,
    );
    await userEvent.click(screen.getByRole('button', {name: 'Yes'}));
    await userEvent.click(screen.getByRole('button', {name: 'Skip the rest'}));
    expect(onDone).toHaveBeenCalledWith(['collects']);
  });
});
