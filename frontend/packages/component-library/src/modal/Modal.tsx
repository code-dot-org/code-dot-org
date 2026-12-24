import {
  Button as MuiButton,
  ButtonProps as MuiButtonProps,
  Typography as MuiTypography,
} from '@mui/material';
import classnames from 'classnames';
import {HTMLAttributes, ReactNode, useState} from 'react';

import CustomDialog from '@/dialog/CustomDialog';

import useTabStopWhileOverflowing from './useTabStopWhileOverflowing';

import moduleStyles from './modal.module.scss';

export interface ModalProps extends HTMLAttributes<HTMLDivElement> {
  /** Modal title */
  title?: string;
  /** Modal description text */
  description?: string;
  /** Modal Custom content (rendered right after/instead Modal description) */
  customContent?: ReactNode;
  /** Custom bottom content (rendered right after Modal actions section).
   *  If this is rendered when there's no `description` prop - make sure to add `dsco-dialog-description` `id`
   *  to the element in custom content which will be representing the dialog description. (Used by screen readers
   *  for dialog's `aria-describedBy` attribute) */
  customBottomContent?: ReactNode;
  /** Controls at the start of the action row, opposite the buttons. They come
   *  after the content and before the buttons in tab order, so they can take
   *  focus when the modal opens; keep destructive actions out of this slot. */
  startActions?: ReactNode;
  /** Modal primary button props */
  primaryButtonProps: MuiButtonProps;
  /** Modal secondary button props */
  secondaryButtonProps?: MuiButtonProps;
  /** @deprecated Modal color mode - use theme provider instead. This prop will be removed in a future version. */
  mode?: 'light' | 'dark';
  /** Custom class name */
  className?: string;
  /** Modal onClose handler */
  onClose?: () => void;
  /** Modal close button aria label */
  closeLabel?: string;
  /** Modal image url */
  imageUrl?: string;
  /** Modal image alt */
  imageAlt?: string;
  /** Modal image placement */
  imagePlacement?: 'top' | 'inline';
  /** z-index for the overlay; defaults to $zindex-modal-backdrop (1040). */
  zIndex?: number;
}

/**
 * ## Production-ready Checklist:
 *  * (✔) implementation of component approved by design team;
 *  * (✔) has storybook, covered with stories and documentation;
 *  * (✔) has tests: test every prop, every state and every interaction that's js related;
 *  * (see ./__tests__/Modal.test.tsx)
 *  * (?) passes accessibility checks;
 *
 * ###  Status: ```Ready for dev```
 *
 * Design System: Modal Component.
 * Renders Modal window that user should interact with.
 *
 * ## Deprecation Notice
 * The `mode` prop is deprecated and will be removed in a future version.
 * Use the theme provider instead for consistent theming across your application.
 */
const Modal: React.FunctionComponent<ModalProps> = ({
  title,
  description,
  primaryButtonProps,
  secondaryButtonProps,
  mode,
  className,
  customContent,
  customBottomContent,
  startActions,
  onClose,
  closeLabel = 'Close modal',
  imageUrl,
  imageAlt,
  imagePlacement = 'top',
  zIndex,
  ...HTMLAttributes
}) => {
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  useTabStopWhileOverflowing(content);

  // Deprecation warning for mode prop
  if (mode) {
    console.warn(
      `Modal: The 'mode' prop is deprecated and will be removed in a future version. ` +
        `Use the theme provider instead. Current usage: mode="${mode}"`,
    );
  }

  return (
    <CustomDialog
      role="dialog"
      className={classnames(
        moduleStyles.modal,
        mode && moduleStyles[`modal-${mode}`],
        className,
      )}
      onClose={onClose}
      closeLabel={closeLabel}
      aria-label={title}
      zIndex={zIndex}
      {...HTMLAttributes}
    >
      <div
        className={classnames(
          moduleStyles.modalTitleSection,
          onClose && moduleStyles.closable,
        )}
      >
        <MuiTypography variant="h3" gutterBottom>
          {title}
        </MuiTypography>
      </div>
      <hr />
      <div
        ref={setContent}
        className={classnames(
          moduleStyles.modalContentSection,
          moduleStyles[`modalContentSection-${imagePlacement}-imagePlacement`],
        )}
      >
        {imageUrl && <img src={imageUrl} alt={imageAlt || ''} />}
        {description && (
          <MuiTypography
            id="dsco-dialog-description"
            className={moduleStyles.modalDescription}
            variant="body2"
            gutterBottom
          >
            {description}
          </MuiTypography>
        )}
        {customContent}
      </div>
      <hr />
      <div className={moduleStyles.modalActionsSection}>
        {startActions && (
          <div className={moduleStyles.modalStartActions}>{startActions}</div>
        )}
        <div className={moduleStyles.modalEndActions}>
          {secondaryButtonProps && (
            <MuiButton
              variant="outlined"
              color={mode === 'dark' ? 'white' : 'secondary'}
              {...secondaryButtonProps}
            />
          )}
          <MuiButton
            variant="contained"
            color={mode === 'dark' ? 'white' : 'primary'}
            {...primaryButtonProps}
          />
        </div>
      </div>
      {customBottomContent && (
        <div className={moduleStyles.modalBottomSection}>
          {customBottomContent}
        </div>
      )}
    </CustomDialog>
  );
};

export default Modal;
