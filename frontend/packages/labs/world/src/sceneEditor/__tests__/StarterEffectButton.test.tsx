// The simple lab's one looping effect, as a button that opens the chooser.

import {fireEvent, render, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {StarterEffectButton} from '../StarterEffectButton';
import {starterEffectChoices} from '../starterEffects';

const shown = (
  props: Partial<React.ComponentProps<typeof StarterEffectButton>['effect']>,
) => {
  const onChoose = vi.fn();
  render(
    <StarterEffectButton
      label="Scene effect"
      name="starter-scene-effect"
      effect={{
        current: '',
        choices: starterEffectChoices('scene'),
        earned: () => true,
        onChoose,
        ...props,
      }}
    />,
  );
  return onChoose;
};

describe('StarterEffectButton', () => {
  it('says the effect held, and none where there is none', () => {
    shown({current: 'vignette'});
    expect(
      screen.getByRole('button', {name: 'Scene effect: Vignette'}),
    ).toBeInTheDocument();
  });

  it('opens the chooser and takes the one chosen', () => {
    const onChoose = shown({});
    fireEvent.click(screen.getByRole('button', {name: 'Scene effect: None'}));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', {name: /^Vignette/}));
    fireEvent.click(dialog.getByRole('button', {name: 'Choose'}));
    expect(onChoose).toHaveBeenCalledWith('vignette');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('takes none as the empty id, and says nothing where nothing changed', () => {
    const onChoose = shown({current: 'vignette'});
    fireEvent.click(screen.getByRole('button', {name: /^Scene effect/}));
    let dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', {name: 'Choose'}));
    expect(onChoose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: /^Scene effect/}));
    dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', {name: /^None/}));
    fireEvent.click(dialog.getByRole('button', {name: 'Choose'}));
    expect(onChoose).toHaveBeenCalledWith('');
  });

  it('shows one a quest holds back as locked, with the quest', () => {
    shown({earned: id => id !== 'rain'});
    fireEvent.click(screen.getByRole('button', {name: /^Scene effect/}));
    const rain = within(screen.getByRole('dialog')).getByRole('button', {
      name: /^Rain(?![a-z])/,
    });
    expect(rain).toHaveAttribute('aria-disabled', 'true');
    expect(rain).toHaveTextContent('Earn this in the quest “Set the scene”.');
  });
});
