// An angle parameter's try-out is a dial, turned by keys as a slider is.

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {ParameterTryOut} from '../ParameterControls';

describe('an angle’s try-out', () => {
  it('is a dial over a full turn, turned by the arrow keys', () => {
    const onChange = vi.fn();
    render(
      <ParameterTryOut
        parameter={{
          id: 'd',
          name: 'direction',
          type: 'angle',
          defaultValue: 45,
        }}
        value={undefined}
        onChange={onChange}
      />,
    );
    const dial = screen.getByRole('slider', {name: 'direction value'});
    expect(dial).toHaveAttribute('aria-valuenow', '45');
    expect(dial).toHaveAttribute('aria-valuemax', '360');
    fireEvent.keyDown(dial, {key: 'ArrowRight'});
    expect(onChange).toHaveBeenLastCalledWith(46);
    fireEvent.keyDown(dial, {key: 'ArrowLeft', shiftKey: true});
    expect(onChange).toHaveBeenLastCalledWith(30);
  });
});
