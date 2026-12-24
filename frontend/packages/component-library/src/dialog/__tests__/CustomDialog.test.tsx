import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useEffect, useRef, useState} from 'react';
import {vi} from 'vitest';

import {ThemeProvider, useTheme} from '@/common/contexts';

import {CustomDialog, CustomDialogProps} from './../index';

const description = (
  <p id="dsco-dialog-description">This is a test dialog content.</p>
);

const getPanel = () => screen.getByRole('dialog');
const getRoot = () => getPanel().closest('.MuiDialog-root') as HTMLElement;
const getFocusContainer = (panel: HTMLElement) =>
  panel.closest('.MuiDialog-container') as HTMLElement;
// The transition's onEntered, and the first-control focus with it, fires on a zero timeout.
const settle = () =>
  act(() => new Promise<void>(resolve => setTimeout(resolve, 10)));

describe('CustomDialog Component', () => {
  const defaultProps: CustomDialogProps = {
    'aria-label': 'Test Custom Dialog',
    onClose: vi.fn(),
    children: description,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.style.overflow = '';
  });

  it('should render the dialog with the provided children', () => {
    render(<CustomDialog {...defaultProps} />);

    expect(getPanel()).toBeInTheDocument();
    expect(
      screen.getByText('This is a test dialog content.'),
    ).toBeInTheDocument();
  });

  it('should call the onClose handler when the close button is clicked', () => {
    render(<CustomDialog {...defaultProps} />);

    fireEvent.click(screen.getByLabelText('Close dialog'));

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('should use closeLabel as the close button aria-label', () => {
    render(<CustomDialog {...defaultProps} closeLabel="Dismiss" />);

    expect(screen.getByRole('button', {name: 'Dismiss'})).toBeInTheDocument();
  });

  it('should not render the close button if onClose is not provided', () => {
    render(<CustomDialog {...defaultProps} onClose={undefined} />);

    expect(screen.queryByLabelText('Close dialog')).not.toBeInTheDocument();
  });

  it('should render the close button after the children', () => {
    render(<CustomDialog {...defaultProps} />);

    expect(getPanel().lastElementChild).toBe(
      screen.getByLabelText('Close dialog'),
    );
    expect(getPanel().firstElementChild).toHaveAttribute(
      'id',
      'dsco-dialog-description',
    );
  });

  it('should color the close button from mode', () => {
    const {unmount} = render(<CustomDialog {...defaultProps} />);
    expect(screen.getByLabelText('Close dialog')).toHaveClass(
      'closeButton-dark',
    );
    unmount();

    render(<CustomDialog {...defaultProps} mode="dark" />);
    expect(screen.getByLabelText('Close dialog')).toHaveClass(
      'closeButton-light',
    );
  });

  it('should warn if the description element with id="dsco-dialog-description" is not provided', () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});
    render(
      <CustomDialog {...defaultProps}>
        <div />
      </CustomDialog>,
    );

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        "Warning: CustomDialog component and it's derivatives (Dialog, Modal components) should have an element with" +
          " id='dsco-dialog-description' to provide a description of dialog for screen readers.",
      ),
    );
    consoleWarnSpy.mockRestore();
  });

  it('should warn if neither aria-label nor aria-labelledby is provided', () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});
    render(<CustomDialog>{description}</CustomDialog>);

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('should have an aria-label or aria-labelledby'),
    );
    consoleWarnSpy.mockRestore();
  });

  it('should not warn when it is labelled and described', () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});
    render(<CustomDialog {...defaultProps} />);

    expect(consoleWarnSpy).not.toHaveBeenCalled();
    consoleWarnSpy.mockRestore();
  });

  it('should lock body scroll when rendered', () => {
    render(<CustomDialog {...defaultProps} />);

    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.paddingRight).toBe('');
  });

  it('should call the onClose handler when Escape is pressed with focus inside', async () => {
    const user = userEvent.setup();
    render(<CustomDialog {...defaultProps} />);
    await waitFor(() =>
      expect(screen.getByLabelText('Close dialog')).toHaveFocus(),
    );

    await user.keyboard('{Escape}');

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('should ignore Escape pressed with focus outside the dialog', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Outside</button>
        <CustomDialog {...defaultProps} />
      </>,
    );
    await settle();

    screen.getByRole('button', {name: 'Outside', hidden: true}).focus();
    await user.keyboard('{Escape}');
    fireEvent.keyDown(document, {key: 'Escape', code: 'Escape'});

    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });

  it('should take back focus that fell to body, so Escape still closes it', async () => {
    const user = userEvent.setup();
    const Steps = () => {
      const [asked, setAsked] = useState(false);
      return (
        <CustomDialog {...defaultProps}>
          {description}
          {asked ? (
            <p>Delete this scene?</p>
          ) : (
            <button type="button" onClick={() => setAsked(true)}>
              Delete
            </button>
          )}
        </CustomDialog>
      );
    };
    render(<Steps />);
    await user.click(await screen.findByRole('button', {name: 'Delete'}));
    await waitFor(() => expect(getPanel()).toHaveFocus());

    await user.keyboard('{Escape}');

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('should take back focus that a disabled control dropped, so Escape still closes it', async () => {
    const user = userEvent.setup();
    const Saving = ({saving}: {saving: boolean}) => (
      <CustomDialog {...defaultProps}>
        {description}
        <button type="button" disabled={saving}>
          Save
        </button>
      </CustomDialog>
    );
    const {rerender} = render(<Saving saving={false} />);
    const save = screen.getByRole('button', {name: 'Save'});
    await waitFor(() => expect(save).toHaveFocus());

    // Chrome blurs a control to body when it becomes disabled; jsdom does neither, so do both by hand.
    act(() => {
      save.blur();
      rerender(<Saving saving />);
    });
    await waitFor(() => expect(getPanel()).toHaveFocus());

    await user.keyboard('{Escape}');

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('should leave focus on body when it left for an overlay outside the dialog', async () => {
    const user = userEvent.setup();
    const Host = ({inside}: {inside: boolean}) => (
      <>
        <aside>
          <p>Drawer text</p>
          <button type="button">Drawer</button>
        </aside>
        <CustomDialog {...defaultProps}>
          {description}
          {inside && <button type="button">Inside</button>}
        </CustomDialog>
      </>
    );
    const {rerender} = render(<Host inside />);
    await waitFor(() =>
      expect(screen.getByRole('button', {name: 'Inside'})).toHaveFocus(),
    );

    await user.click(
      screen.getByRole('button', {name: 'Drawer', hidden: true}),
    );
    await user.click(screen.getByText('Drawer text'));
    rerender(<Host inside={false} />);
    // Longer than the 50ms MUI's trap waits before it checks focus.
    await act(() => new Promise<void>(resolve => setTimeout(resolve, 100)));

    expect(document.body).toHaveFocus();
  });

  it('should keep an Escape it handles from reaching document listeners', () => {
    const onDocumentKeyDown = vi.fn();
    document.addEventListener('keydown', onDocumentKeyDown);
    render(<CustomDialog {...defaultProps} />);
    fireEvent.keyDown(screen.getByLabelText('Close dialog'), {
      key: 'Escape',
      code: 'Escape',
    });
    document.removeEventListener('keydown', onDocumentKeyDown);

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
    expect(onDocumentKeyDown).not.toHaveBeenCalled();
  });

  it('should let Escape reach document listeners when there is no onClose', () => {
    const onDocumentKeyDown = vi.fn();
    document.addEventListener('keydown', onDocumentKeyDown);
    render(<CustomDialog {...defaultProps} onClose={undefined} />);
    fireEvent.keyDown(getPanel(), {key: 'Escape', code: 'Escape'});
    document.removeEventListener('keydown', onDocumentKeyDown);

    expect(onDocumentKeyDown).toHaveBeenCalledTimes(1);
    expect(getPanel()).toBeInTheDocument();
  });

  it('should not close on a backdrop click', () => {
    render(<CustomDialog {...defaultProps} />);
    const container = getRoot().querySelector(
      '.MuiDialog-container',
    ) as HTMLElement;
    fireEvent.mouseDown(container);
    fireEvent.click(container);

    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });

  it('should render additional HTML attributes passed via the props', () => {
    render(<CustomDialog {...defaultProps} role="alertdialog" />);

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('should put className, id, style, title, data-theme and handlers on the panel', () => {
    const onClick = vi.fn();
    render(
      <CustomDialog
        {...defaultProps}
        className="consumerClass"
        id="consumerId"
        style={{width: 123}}
        title="Native title"
        data-theme="Dark"
        onClick={onClick}
      />,
    );
    const panel = getPanel();

    expect(panel).toHaveClass('customDialog', 'consumerClass');
    expect(panel).toHaveAttribute('id', 'consumerId');
    expect(panel.style.width).toBe('123px');
    expect(panel).toHaveAttribute('title', 'Native title');
    expect(panel).toHaveAttribute('data-theme', 'Dark');
    fireEvent.click(panel);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('should render the panel as a plain div without Paper styles or props', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error');
    render(<CustomDialog {...defaultProps} />);
    const panel = getPanel();

    expect(panel.tagName).toBe('DIV');
    expect(panel.className).not.toMatch(/(^|\s)css-/);
    expect(panel).not.toHaveClass('MuiPaper-root');
    for (const attr of ['ownerstate', 'elevation', 'as']) {
      expect(panel).not.toHaveAttribute(attr);
    }
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('should label and describe the panel as the legacy dialog does', () => {
    render(<CustomDialog {...defaultProps} />);
    const panel = getPanel();

    expect(panel).toHaveAttribute('aria-label', 'Test Custom Dialog');
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(panel).toHaveAttribute(
      'aria-describedby',
      'dsco-dialog-description',
    );
    expect(panel).not.toHaveAttribute('aria-labelledby');
  });

  it('should pass aria-labelledby and aria-describedby through', () => {
    render(
      <CustomDialog
        aria-labelledby="heading"
        aria-describedby="custom-description"
      >
        <h2 id="heading">Heading</h2>
        <p id="dsco-dialog-description">Description</p>
      </CustomDialog>,
    );
    const panel = screen.getByRole('dialog', {name: 'Heading'});

    expect(panel).toHaveAttribute('aria-labelledby', 'heading');
    expect(panel).not.toHaveAttribute('aria-label');
    expect(panel).toHaveAttribute('aria-describedby', 'custom-description');
  });

  it('should render on document.body, outside the render container', () => {
    const {container} = render(<CustomDialog {...defaultProps} />);

    expect(container.contains(getPanel())).toBe(false);
    expect(getRoot().parentElement).toBe(document.body);
  });

  it('should keep the legacy overlay marker and z-index on the MUI root', () => {
    render(<CustomDialog {...defaultProps} />);
    const root = getRoot();

    expect(root).toHaveClass('customDialogOverlay');
    expect(root.matches('.customDialogOverlay.MuiDialog-root')).toBe(true);
    expect(
      root
        .querySelector(':scope > .MuiBackdrop-root')
        ?.matches('.customDialogOverlay > .MuiBackdrop-root'),
    ).toBe(true);
    expect(
      getComputedStyle(root).getPropertyValue('--cdo-dialog-z-index'),
    ).toBe('');
  });

  it('should set --cdo-dialog-z-index on the root from zIndex', () => {
    render(<CustomDialog {...defaultProps} zIndex={5000} />);

    expect(
      getComputedStyle(getRoot()).getPropertyValue('--cdo-dialog-z-index'),
    ).toBe('5000');
    expect(getRoot().style.zIndex).toBe('');
  });

  it('should honor a zIndex of 0', () => {
    render(<CustomDialog {...defaultProps} zIndex={0} />);

    expect(
      getComputedStyle(getRoot()).getPropertyValue('--cdo-dialog-z-index'),
    ).toBe('0');
  });

  it('should aria-hide the rest of the page while open and restore it on close', () => {
    const Host = ({open}: {open: boolean}) => (
      <>
        <button type="button">Outside</button>
        {open && <CustomDialog {...defaultProps} />}
      </>
    );
    const {container, rerender} = render(<Host open />);

    expect(container).toHaveAttribute('aria-hidden', 'true');
    expect(getRoot()).not.toHaveAttribute('aria-hidden');
    expect(
      screen.queryByRole('button', {name: 'Outside'}),
    ).not.toBeInTheDocument();

    rerender(<Host open={false} />);

    expect(container).not.toHaveAttribute('aria-hidden');
    expect(screen.getByRole('button', {name: 'Outside'})).toBeInTheDocument();
  });

  it('should leave data-theme off the panel outside a ThemeProvider', () => {
    render(<CustomDialog {...defaultProps} />);

    expect(getPanel()).not.toHaveAttribute('data-theme');
  });

  it('should put the enclosing ThemeProvider theme on the panel', () => {
    const ThemeToggle = () => {
      const {toggleTheme} = useTheme();
      return (
        <button type="button" onClick={toggleTheme}>
          Toggle theme
        </button>
      );
    };
    render(
      <ThemeProvider>
        <CustomDialog {...defaultProps}>
          {description}
          <ThemeToggle />
        </CustomDialog>
      </ThemeProvider>,
    );

    expect(getPanel()).toHaveAttribute('data-theme', 'Light');
    fireEvent.click(screen.getByRole('button', {name: 'Toggle theme'}));
    expect(getPanel()).toHaveAttribute('data-theme', 'Dark');
  });

  it('should let an explicit data-theme win over the ThemeProvider theme', () => {
    render(
      <ThemeProvider>
        <CustomDialog {...defaultProps} data-theme="Dark" />
      </ThemeProvider>,
    );

    expect(getPanel()).toHaveAttribute('data-theme', 'Dark');
  });

  it('should focus the first focusable element once entered and restore focus on unmount', async () => {
    const Host = () => {
      const [isOpen, setIsOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setIsOpen(true)}>
            Opener
          </button>
          {isOpen && (
            <CustomDialog
              aria-label="Focus test"
              onClose={() => setIsOpen(false)}
            >
              <p id="dsco-dialog-description">Description</p>
              <button type="button">First</button>
            </CustomDialog>
          )}
        </>
      );
    };
    render(<Host />);
    const opener = screen.getByRole('button', {name: 'Opener'});
    opener.focus();
    fireEvent.click(opener);

    expect(document.activeElement).toBe(getFocusContainer(getPanel()));
    await waitFor(() =>
      expect(screen.getByRole('button', {name: 'First'})).toHaveFocus(),
    );

    fireEvent.click(screen.getByLabelText('Close dialog'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(opener);
  });

  it('should skip disabled controls when choosing the first focusable element', async () => {
    render(
      <CustomDialog {...defaultProps}>
        <p id="dsco-dialog-description">Description</p>
        <button type="button" disabled>
          Disabled
        </button>
        <button type="button">Enabled</button>
      </CustomDialog>,
    );

    await waitFor(() =>
      expect(screen.getByRole('button', {name: 'Enabled'})).toHaveFocus(),
    );
  });

  it('should pass over a match that cannot take focus, such as a hidden input', async () => {
    render(
      <CustomDialog {...defaultProps}>
        <p id="dsco-dialog-description">Description</p>
        <input type="hidden" name="token" value="t" />
        <button type="button">Visible</button>
      </CustomDialog>,
    );

    await waitFor(() =>
      expect(screen.getByRole('button', {name: 'Visible'})).toHaveFocus(),
    );
  });

  it('should keep focus that a mount effect moved into the panel', async () => {
    const Target = () => {
      const inputRef = useRef<HTMLInputElement>(null);
      useEffect(() => inputRef.current?.focus(), []);
      return <input aria-label="Target" ref={inputRef} />;
    };
    render(
      <CustomDialog {...defaultProps}>
        <p id="dsco-dialog-description">Description</p>
        <button type="button">First</button>
        <Target />
      </CustomDialog>,
    );
    await settle();

    expect(screen.getByRole('textbox', {name: 'Target'})).toHaveFocus();
  });

  it('should leave focus on an outside control that took it before the dialog entered', async () => {
    const Overlay = () => {
      const ref = useRef<HTMLInputElement>(null);
      useEffect(() => ref.current?.focus(), []);
      return <input ref={ref} aria-label="Overlay" />;
    };
    const Host = ({overlay}: {overlay: boolean}) => (
      <>
        <CustomDialog {...defaultProps}>
          <p id="dsco-dialog-description">Description</p>
          <button type="button">First</button>
        </CustomDialog>
        {overlay && <Overlay />}
      </>
    );
    const {rerender} = render(<Host overlay={false} />);
    rerender(<Host overlay />);
    await settle();

    expect(
      screen.getByRole('textbox', {name: 'Overlay', hidden: true}),
    ).toHaveFocus();
  });

  it('should focus the panel when it has nothing focusable', async () => {
    render(
      <CustomDialog aria-label="Nothing to focus">{description}</CustomDialog>,
    );
    await settle();

    expect(getPanel()).toHaveFocus();
    expect(getPanel()).toHaveAttribute('tabindex', '-1');
  });

  it('should let focus move to a control outside the dialog', async () => {
    render(
      <>
        <button type="button">Outside</button>
        <CustomDialog {...defaultProps}>
          <p id="dsco-dialog-description">Description</p>
          <button type="button">First</button>
        </CustomDialog>
      </>,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', {name: 'First'})).toHaveFocus(),
    );

    const outside = screen.getByRole('button', {name: 'Outside', hidden: true});
    outside.focus();
    await settle();

    expect(outside).toHaveFocus();
  });

  it('should wrap Tab and Shift+Tab inside the panel', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <CustomDialog {...defaultProps}>
          <p id="dsco-dialog-description">Description</p>
          <button type="button">First</button>
        </CustomDialog>
        <button type="button">After</button>
      </>,
    );
    const first = screen.getByRole('button', {name: 'First'});
    const last = screen.getByLabelText('Close dialog');
    await waitFor(() => expect(first).toHaveFocus());

    await user.tab();
    expect(last).toHaveFocus();

    await user.tab();
    expect(first).toHaveFocus();

    await user.tab({shift: true});
    expect(last).toHaveFocus();
  });

  it('should restore focus to an opener inside the dialog underneath', async () => {
    const Nested = ({second}: {second: boolean}) => (
      <>
        <CustomDialog aria-label="First">
          <p id="dsco-dialog-description">First</p>
          <button type="button">Opener</button>
        </CustomDialog>
        {second && (
          <CustomDialog aria-label="Second">
            <p id="dsco-dialog-description">Second</p>
            <button type="button">In second</button>
          </CustomDialog>
        )}
      </>
    );
    const {rerender} = render(<Nested second={false} />);
    const opener = screen.getByRole('button', {name: 'Opener'});
    await waitFor(() => expect(opener).toHaveFocus());

    rerender(<Nested second />);
    await waitFor(() =>
      expect(screen.getByRole('button', {name: 'In second'})).toHaveFocus(),
    );

    rerender(<Nested second={false} />);
    await waitFor(() => expect(opener).toHaveFocus());
  });

  describe('with two dialogs open', () => {
    const Host = ({first, second}: {first: boolean; second: boolean}) => (
      <>
        {first && (
          <CustomDialog aria-label="First">
            <p id="dsco-dialog-description">First</p>
          </CustomDialog>
        )}
        {second && (
          <CustomDialog aria-label="Second">
            <p id="dsco-dialog-description">Second</p>
          </CustomDialog>
        )}
      </>
    );

    it.each([
      ['first', {first: false, second: true}],
      ['second', {first: true, second: false}],
    ])(
      'should restore body scroll only after the last dialog closes (%s closes first)',
      (_order, afterFirstClose) => {
        document.body.style.overflow = 'auto';
        const {rerender} = render(<Host first second />);
        expect(document.body.style.overflow).toBe('hidden');

        rerender(<Host {...afterFirstClose} />);
        expect(document.body.style.overflow).toBe('hidden');

        rerender(<Host first={false} second={false} />);
        expect(document.body.style.overflow).toBe('auto');
        expect(document.body.style.paddingRight).toBe('');
      },
    );

    it.each([
      ['first', {first: false, second: true}, {first: true, second: false}],
      ['second', {first: true, second: false}, {first: false, second: true}],
    ])(
      'should hold the lock while a later dialog is open after the %s one to open closes',
      (_earlier, onlyLater, onlyEarlier) => {
        document.body.style.overflow = 'auto';
        const {rerender} = render(<Host {...onlyEarlier} />);
        rerender(<Host first second />);

        rerender(<Host {...onlyLater} />);
        expect(document.body.style.overflow).toBe('hidden');

        rerender(<Host first={false} second={false} />);
        expect(document.body.style.overflow).toBe('auto');
      },
    );

    it('should expose only the dialog opened last, and the other again once it closes', () => {
      const {rerender} = render(<Host first second />);

      expect(screen.getByRole('dialog')).toHaveAccessibleName('Second');
      expect(
        screen.getByRole('dialog', {name: 'First', hidden: true}),
      ).toBeInTheDocument();

      rerender(<Host first second={false} />);

      expect(screen.getByRole('dialog')).toHaveAccessibleName('First');
    });

    it('should focus the dialog opened last and wrap Tab inside it', async () => {
      const user = userEvent.setup();
      render(
        <>
          <CustomDialog aria-label="First">
            <p id="dsco-dialog-description">First</p>
            <button type="button">In first</button>
          </CustomDialog>
          <CustomDialog aria-label="Second">
            <p id="dsco-dialog-description">Second</p>
            <button type="button">In second</button>
          </CustomDialog>
        </>,
      );
      await waitFor(() =>
        expect(screen.getByRole('button', {name: 'In second'})).toHaveFocus(),
      );

      await user.tab();
      expect(screen.getByRole('button', {name: 'In second'})).toHaveFocus();

      await user.tab({shift: true});
      expect(screen.getByRole('button', {name: 'In second'})).toHaveFocus();
    });

    describe('on Escape', () => {
      const onFirstClose = vi.fn();
      const onSecondClose = vi.fn();
      const renderBoth = () =>
        render(
          <>
            <CustomDialog aria-label="First" onClose={onFirstClose}>
              <p id="dsco-dialog-description">First</p>
            </CustomDialog>
            <CustomDialog aria-label="Second" onClose={onSecondClose}>
              <p id="dsco-dialog-description">Second</p>
            </CustomDialog>
          </>,
        );

      it('should close only the dialog opened last', () => {
        renderBoth();
        fireEvent.keyDown(screen.getByRole('dialog', {name: 'Second'}), {
          key: 'Escape',
          code: 'Escape',
        });

        expect(onFirstClose).not.toHaveBeenCalled();
        expect(onSecondClose).toHaveBeenCalledTimes(1);
      });

      it('should ignore Escape pressed inside the dialog underneath', () => {
        renderBoth();
        fireEvent.keyDown(
          screen.getByRole('dialog', {name: 'First', hidden: true}),
          {
            key: 'Escape',
            code: 'Escape',
          },
        );

        expect(onFirstClose).not.toHaveBeenCalled();
        expect(onSecondClose).not.toHaveBeenCalled();
      });

      it('should close only an inner dialog opened inside the outer one', () => {
        const Nested = ({inner}: {inner: boolean}) => (
          <CustomDialog aria-label="First" onClose={onFirstClose}>
            <p id="dsco-dialog-description">First</p>
            {inner && (
              <CustomDialog aria-label="Second" onClose={onSecondClose}>
                <p id="dsco-dialog-description">Second</p>
              </CustomDialog>
            )}
          </CustomDialog>
        );
        const {rerender} = render(<Nested inner={false} />);
        rerender(<Nested inner />);
        fireEvent.keyDown(screen.getByRole('dialog', {name: 'Second'}), {
          key: 'Escape',
          code: 'Escape',
        });

        expect(onFirstClose).not.toHaveBeenCalled();
        expect(onSecondClose).toHaveBeenCalledTimes(1);
      });

      it('should give focus a control dropped in an inner dialog back to the inner one', async () => {
        const user = userEvent.setup();
        const Step = () => {
          const [next, setNext] = useState(false);
          return next ? (
            <p>Step 2</p>
          ) : (
            <button type="button" onClick={() => setNext(true)}>
              Next
            </button>
          );
        };
        const Nested = ({inner}: {inner: boolean}) => (
          <CustomDialog aria-label="First" onClose={onFirstClose}>
            <p id="dsco-dialog-description">First</p>
            {inner && (
              <CustomDialog aria-label="Second" onClose={onSecondClose}>
                <p id="dsco-dialog-description">Second</p>
                <Step />
              </CustomDialog>
            )}
          </CustomDialog>
        );
        const {rerender} = render(<Nested inner={false} />);
        await settle();
        rerender(<Nested inner />);
        await user.click(await screen.findByRole('button', {name: 'Next'}));
        await waitFor(() =>
          expect(screen.getByRole('dialog', {name: 'Second'})).toHaveFocus(),
        );

        await user.keyboard('{Escape}');

        expect(onFirstClose).not.toHaveBeenCalled();
        expect(onSecondClose).toHaveBeenCalledTimes(1);
      });
    });
  });
});
