// The join between Codebridge's text-file world and the editor's document
// world: parse on open, serialize on change, and say so when the file is
// broken rather than replacing it.

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {serializeEffectDocument} from '../model';
import {rippleEffect} from '../stock';

const sources = {epoch: 0};
vi.mock('@code-dot-org/lab/contexts', async importOriginal => ({
  ...(await importOriginal<object>()),
  useSources: () => ({
    currentSources: {source: {files: {}, folders: {}}},
    updateSources: vi.fn(),
    sourcesEpoch: sources.epoch,
  }),
}));

const {EffectFileEditor} = await import('../EffectFileEditor');

const props = (overrides: Partial<Parameters<typeof EffectFileEditor>[0]>) => ({
  fileId: 'ripple',
  language: 'effect',
  initialContents: '',
  isReadOnly: false,
  onChange: vi.fn(),
  ...overrides,
});

describe('EffectFileEditor', () => {
  it('opens a stored effect by name', () => {
    render(
      <EffectFileEditor
        {...props({initialContents: serializeEffectDocument(rippleEffect)})}
      />,
    );

    // In the page's head, as the name that opens the effect picker.
    expect(screen.getByRole('button', {name: /Ripple/})).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
    expect(screen.queryByLabelText('Effect name')).toBeNull();
  });

  it('treats an empty file as a new effect, not a broken one', () => {
    // Codebridge creates a new file with no contents at all.
    render(<EffectFileEditor {...props({initialContents: ''})} />);

    expect(screen.getByLabelText('Effect description')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports a file it cannot parse, and shows what is in it', () => {
    // Not replaced with a blank effect: overwriting what the learner has is
    // worse than refusing to open it.
    render(<EffectFileEditor {...props({initialContents: '{"nope": true'})} />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('not valid JSON');
    expect(alert).toHaveTextContent('{"nope": true');
  });

  it('does not write the file back merely for opening it', () => {
    // A serialize-on-mount would dirty the project and churn stored text for a
    // document identical to the one on disk.
    const onChange = vi.fn();
    render(
      <EffectFileEditor
        {...props({
          initialContents: serializeEffectDocument(rippleEffect),
          onChange,
        })}
      />,
    );

    expect(onChange).not.toHaveBeenCalled();
  });

  it('serializes an edit back to file text', () => {
    const onChange = vi.fn();
    render(
      <EffectFileEditor
        {...props({
          initialContents: serializeEffectDocument(rippleEffect),
          onChange,
        })}
      />,
    );

    fireEvent.change(screen.getByLabelText('Effect description'), {
      target: {value: 'Wavy'},
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    const written = onChange.mock.calls[0][0] as string;
    expect(JSON.parse(written).description).toBe('Wavy');
  });

  it('passes a read-only workspace through to the editor', () => {
    render(
      <EffectFileEditor
        {...props({
          initialContents: serializeEffectDocument(rippleEffect),
          isReadOnly: true,
        })}
      />,
    );

    expect(screen.getByLabelText('Effect description')).toBeDisabled();
    expect(screen.queryByRole('button', {name: 'Effect actions'})).toBeNull();
  });

  it('reads the file again when the project is replaced, as by a rename', () => {
    const onChange = vi.fn();
    const contents = serializeEffectDocument(rippleEffect);
    const {rerender} = render(
      <EffectFileEditor {...props({initialContents: contents, onChange})} />,
    );
    sources.epoch = 1;
    rerender(
      <EffectFileEditor
        {...props({
          initialContents: serializeEffectDocument({
            ...rippleEffect,
            name: 'Wave',
          }),
          onChange,
        })}
      />,
    );
    expect(screen.getByRole('button', {name: /Wave/})).toBeInTheDocument();

    // …and an edit after it keeps the new name, rather than writing the old.
    fireEvent.change(screen.getByLabelText('Effect description'), {
      target: {value: 'Wavy'},
    });
    expect(JSON.parse(onChange.mock.calls.at(-1)?.[0] as string).name).toBe(
      'Wave',
    );
    sources.epoch = 0;
  });
});
