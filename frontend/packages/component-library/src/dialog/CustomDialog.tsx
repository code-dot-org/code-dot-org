import {Dialog as MuiDialog} from '@mui/material';
import classnames from 'classnames';
import omit from 'lodash/omit';
import {
  forwardRef,
  HTMLAttributes,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
} from 'react';

import CloseButton from '@/closeButton';
import useBodyScrollLock from '@/common/hooks/useBodyScrollLock';

import moduleStyles from './customDialog.module.scss';

export interface CustomDialogProps extends HTMLAttributes<HTMLDivElement> {
  /** Close button color: 'light' gives a dark X, 'dark' a light one. The panel does not change. */
  mode?: 'light' | 'dark';
  /** Custom class name, applied to the panel (the role="dialog" element) */
  className?: string;
  /** onClose handler, for the close button and for Escape pressed inside the top dialog. Without it there is no close button and Escape does nothing. A backdrop click never closes. */
  onClose?: () => void;
  /** Close button aria label; defaults to 'Close dialog' */
  closeLabel?: string;
  /** z-index for the overlay, set through --cdo-dialog-z-index; defaults to $zindex-modal-backdrop (1040). 0 is honored. */
  zIndex?: number;
  /** Panel content */
  children?: ReactNode;
}

type PanelProps = HTMLAttributes<HTMLDivElement> & {
  ownerState?: unknown;
  elevation?: unknown;
  as?: unknown;
};

// MUI passes Paper's props to the paper slot; a plain div keeps Paper's emotion styles off the panel.
const DialogPanel = forwardRef<HTMLDivElement, PanelProps>(
  function DialogPanel(props, ref) {
    return (
      <div ref={ref} {...omit(props, ['ownerState', 'elevation', 'as'])} />
    );
  },
);

// The legacy trap's initial-focus targets, minus the ones focus() ignores: disabled controls and links without href.
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), ' +
  'textarea:not([disabled]), select:not([disabled]), ' +
  '[tabindex]:not([tabindex="-1"])';

// ModalManager aria-hides its container's other children; this one has none, so the page stays exposed, as with the legacy dialog.
let detachedContainer: HTMLDivElement | null = null;
const getDetachedContainer = () => {
  if (!detachedContainer) {
    detachedContainer = document.createElement('div');
  }
  return detachedContainer;
};

/**
 * ###  Status: ```Ready for dev```
 *
 * Design System: CustomDialog on MUI `Dialog`, rendered in place (no portal).
 * The focus trap and Escape are MUI's. Scroll lock comes from the DSCO hook in
 * `src/common/hooks`, not from MUI.
 */
const CustomDialog: React.FunctionComponent<CustomDialogProps> = ({
  mode = 'light',
  className,
  onClose,
  closeLabel = 'Close dialog',
  zIndex,
  children,
  role = 'dialog',
  ['aria-label']: ariaLabel,
  ['aria-labelledby']: ariaLabelledBy,
  ...HTMLAttributes
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(true);

  // MUI reports a backdrop click as a close reason; the DSCO dialog never closed on one.
  const handleClose = useCallback(
    (_event: object, reason: 'backdropClick' | 'escapeKeyDown') => {
      if (reason === 'escapeKeyDown') onClose?.();
    },
    [onClose],
  );

  // Runs after MUI's trap has focused its container and after mount effects; focus that anything moved since stays put.
  const focusFirstControl = useCallback(() => {
    const panel = panelRef.current;
    const active = document.activeElement;
    const untouched =
      !active ||
      active === document.body ||
      active === panel?.closest('.MuiDialog-container');
    if (!panel || !untouched) return;
    // A match can refuse focus (a hidden input, an invisible control), so stop at the first that takes it.
    for (const el of panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) {
      el.focus();
      if (document.activeElement === el) return;
    }
    // MUI's container has no role; the panel does, so a screen reader announces the dialog.
    panel.focus();
  }, []);

  // With disableEnforceFocus nothing returns focus that drops to body, and MUI hears Escape only from inside.
  useEffect(() => {
    const panel = panelRef.current;
    const root = panel?.closest('.MuiDialog-root');
    if (!panel || !root) return;
    let focused: Element | null = null;
    const takeBack = (target: Element) => {
      if (
        focused !== target ||
        !panel.isConnected ||
        document.activeElement !== document.body
      ) {
        return;
      }
      focused = null;
      panel.focus();
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Element;
      // With disablePortal a nested dialog renders inside this panel; its own panel tracks its focus.
      if (target.closest('.MuiDialog-root') === root) focused = target;
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget) {
        focused = null;
        return;
      }
      const target = event.target as Element;
      // Chrome drops focus to body, with no DOM removal, when the focused control is disabled or hidden.
      setTimeout(() => {
        if (
          target.matches(':disabled') ||
          target.checkVisibility?.() === false
        ) {
          takeBack(target);
        }
      });
    };
    // Firefox and Safari fire no focusout when the focused element is removed.
    const observer = new MutationObserver(() => {
      if (focused && !focused.isConnected) takeBack(focused);
    });
    panel.addEventListener('focusin', onFocusIn);
    panel.addEventListener('focusout', onFocusOut);
    observer.observe(panel, {childList: true, subtree: true});
    return () => {
      panel.removeEventListener('focusin', onFocusIn);
      panel.removeEventListener('focusout', onFocusOut);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const hasDescriptionId = panelRef.current?.querySelector(
      '#dsco-dialog-description',
    );
    if (!hasDescriptionId) {
      console.warn(
        "Warning: CustomDialog component and it's derivatives (Dialog, Modal components) should have an element with" +
          " id='dsco-dialog-description' to provide a description of dialog for screen readers.",
      );
    }
  }, []);

  useEffect(() => {
    if (!ariaLabel && !ariaLabelledBy) {
      console.warn(
        "Warning: CustomDialog component and it's derivatives (Dialog, Modal components) should have" +
          ' an aria-label or aria-labelledby attribute.',
      );
    }
  }, [ariaLabel, ariaLabelledBy]);

  return (
    <MuiDialog
      open
      // Portal, scroll lock and the plain panel stay legacy; see Deferred changes in DIALOG_MIGRATION_TO_MUI.md.
      disablePortal
      container={getDetachedContainer}
      disableScrollLock
      onClose={onClose && handleClose}
      // Without onClose MUI would still stop Escape from reaching listeners outside the dialog.
      disableEscapeKeyDown={!onClose}
      // Overlays MUI does not track (BaseDialog, persistent drawers, Bootstrap modals) open over the dialog and must keep focus; Tab still wraps.
      disableEnforceFocus
      transitionDuration={0}
      className={moduleStyles.customDialogOverlay}
      sx={zIndex === undefined ? undefined : {'--cdo-dialog-z-index': zIndex}}
      slots={{paper: DialogPanel}}
      slotProps={{
        transition: {onEntered: focusFirstControl},
        paper: {
          ref: panelRef,
          role,
          tabIndex: -1,
          'aria-label': ariaLabel,
          // An explicit undefined keeps MUI's generated id, which nothing carries, off the panel.
          'aria-labelledby': ariaLabelledBy,
          'aria-describedby': 'dsco-dialog-description',
          className: classnames(moduleStyles.customDialog, className),
          ...HTMLAttributes,
        },
      }}
    >
      {children}

      {onClose && (
        <CloseButton
          aria-label={closeLabel}
          onClick={onClose}
          color={mode === 'light' ? 'dark' : 'light'}
          size="l"
          className={moduleStyles.customDialogCloseButton}
        />
      )}
    </MuiDialog>
  );
};

export default CustomDialog;
