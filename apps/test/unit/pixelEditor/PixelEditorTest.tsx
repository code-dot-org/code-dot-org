import {fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import PixelEditor from '@cdo/apps/pixelEditor/PixelEditor';

jest.mock('@cdo/apps/util/HttpClient', () => ({
  __esModule: true,
  default: {get: jest.fn(() => new Promise(() => {}))},
}));

// The picture never loads in jsdom; the keyboard shortcuts work without it.
const renderEditor = (readOnly = false) =>
  render(
    <>
      <textarea aria-label="Explanation" />
      <PixelEditor
        imageUrl="data:image/png;base64,"
        onSave={jest.fn()}
        readOnly={readOnly}
      >
        {parts => (
          <>
            {parts.toolbar}
            {parts.canvas}
          </>
        )}
      </PixelEditor>
    </>
  );

const eraser = () => screen.getByRole('button', {name: /^Eraser/});

describe('PixelEditor keyboard shortcuts', () => {
  it('takes Ctrl+Z and tool letters with focus on the page', () => {
    renderEditor();
    expect(fireEvent.keyDown(document.body, {key: 'z', ctrlKey: true})).toBe(
      false
    );
    fireEvent.keyDown(document.body, {key: 'e'});
    expect(eraser()).toHaveAttribute('aria-pressed', 'true');
  });

  it('leaves Ctrl+Z and letters to a focused text field', () => {
    renderEditor();
    const field = screen.getByRole('textbox', {name: 'Explanation'});
    expect(fireEvent.keyDown(field, {key: 'z', ctrlKey: true})).toBe(true);
    fireEvent.keyDown(field, {key: 'e'});
    expect(eraser()).toHaveAttribute('aria-pressed', 'false');
  });

  it('ignores every shortcut when read-only', () => {
    renderEditor(true);
    expect(fireEvent.keyDown(document.body, {key: 'z', ctrlKey: true})).toBe(
      true
    );
    fireEvent.keyDown(document.body, {key: 'e'});
    expect(eraser()).toHaveAttribute('aria-pressed', 'false');
  });

  it('takes the canvas out of the tab order when read-only', () => {
    renderEditor(true);
    const canvas = screen.getByRole('application', {name: 'Drawing canvas'});
    expect(canvas).toHaveAttribute('tabindex', '-1');
    expect(canvas).toHaveAttribute('aria-disabled', 'true');
  });
});
