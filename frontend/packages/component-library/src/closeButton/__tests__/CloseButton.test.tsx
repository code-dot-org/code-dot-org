import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';

import CloseButton from '@/closeButton';

describe('Design System - CloseButton', () => {
  it('renders with default props', () => {
    render(<CloseButton onClick={() => {}} aria-label="default close" />);

    const button = screen.getByRole('button');
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-label', 'default close');
  });

  it('defaults to the primary color', () => {
    render(<CloseButton onClick={() => {}} aria-label="default close" />);

    expect(screen.getByRole('button').className).toMatch(/closeButton-primary/);
  });

  it.each([
    'primary',
    'secondary',
    'brand',
    'pink',
    'orange',
    'success',
    'error',
    'warning',
    'info',
  ] as const)('applies the %s color class', color => {
    render(<CloseButton onClick={() => {}} aria-label="close" color={color} />);

    expect(screen.getByRole('button').className).toMatch(
      new RegExp(`closeButton-${color}`),
    );
  });

  it('keeps the dark and light class names', () => {
    render(
      <>
        <CloseButton onClick={() => {}} aria-label="dark" color="dark" />
        <CloseButton onClick={() => {}} aria-label="light" color="light" />
      </>,
    );

    expect(screen.getByLabelText('dark').className).toMatch(/closeButton-dark/);
    expect(screen.getByLabelText('light').className).toMatch(
      /closeButton-light/,
    );
  });

  it('applies custom class name', () => {
    const className = 'custom-class';
    render(
      <CloseButton
        aria-label="custom className close"
        onClick={() => {}}
        className={className}
      />,
    );

    const button = screen.getByRole('button');
    // TODO [Design2-197] - Create a visual test for this case instead of checking for class name

    expect(button).toHaveClass(className);
  });

  it('calls onClick when clicked', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <CloseButton aria-label="Close to test onClick" onClick={handleClick} />,
    );

    const button = screen.getByRole('button');
    await user.click(button);

    expect(handleClick).toHaveBeenCalledTimes(1);
  });
});
