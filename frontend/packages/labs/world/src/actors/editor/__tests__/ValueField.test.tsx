// A value's field, by its type: here, a picture (specs/ACTORS_AS_DATA_PLAN.md,
// step 4).

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {ValueField} from '../ValueField';

const show = (value: string) => {
  const onValue = vi.fn();
  render(
    <ValueField
      name="face"
      label="Face"
      type="picture"
      value={value}
      onValue={onValue}
      isReadOnly={false}
      pictures={['ace.png', 'king.png']}
    />,
  );
  return {onValue, field: screen.getByLabelText('Face') as HTMLSelectElement};
};

describe('a picture’s field', () => {
  it('offers the project’s pictures, and none', () => {
    const {field} = show('ace.png');
    expect([...field.options].map(option => option.value)).toEqual([
      '',
      'ace.png',
      'king.png',
    ]);
    expect(field.value).toBe('ace.png');
  });

  it('says what it holds even when the project no longer has it', () => {
    const {field} = show('gone.png');
    expect(field.value).toBe('gone.png');
  });

  it('is changed by choosing one', () => {
    const {onValue, field} = show('');
    fireEvent.change(field, {target: {value: 'king.png'}});
    expect(onValue).toHaveBeenCalledWith('king.png');
  });
});

describe('a bounded number’s field', () => {
  const showRanged = () => {
    const onValue = vi.fn();
    render(
      <ValueField
        name="speed"
        label="Speed"
        type="number"
        value="3"
        onValue={onValue}
        isReadOnly={false}
        range={{min: 0, max: 12, step: 0.2}}
      />,
    );
    return {
      onValue,
      slider: screen.getByRole('slider', {name: 'Speed'}) as HTMLInputElement,
      number: screen.getByRole('spinbutton', {name: 'Speed'}),
    };
  };

  it('is a slider over its range beside the number', () => {
    const {slider, number} = showRanged();
    expect([slider.min, slider.max, slider.step, slider.value]).toEqual([
      '0',
      '12',
      '0.2',
      '3',
    ]);
    expect(number).toHaveValue(3);
  });

  it('writes the slider once it is let go, and a typed number in range', () => {
    const {onValue, slider, number} = showRanged();
    fireEvent.change(slider, {target: {value: '5'}});
    expect(onValue).not.toHaveBeenCalled();
    expect(number).toHaveValue(5);
    fireEvent.pointerUp(slider);
    expect(onValue).toHaveBeenLastCalledWith('5');
    fireEvent.change(number, {target: {value: '40'}});
    fireEvent.blur(number);
    expect(onValue).toHaveBeenLastCalledWith('12');
  });
});
