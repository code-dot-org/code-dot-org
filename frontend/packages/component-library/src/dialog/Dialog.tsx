import {
  Button as MuiButton,
  ButtonProps as MuiButtonProps,
  Typography as MuiTypography,
} from '@mui/material';
import classnames from 'classnames';
import {HTMLAttributes, ReactNode} from 'react';

import FontAwesomeV6Icon, {FontAwesomeV6IconProps} from '@/fontAwesomeV6Icon';

import CustomDialog from './CustomDialog';

import moduleStyles from './dialog.module.scss';

export interface DialogProps extends HTMLAttributes<HTMLDivElement> {
  /** Dialog title, an h2; also the panel's aria-label */
  title?: string;
  /** Dialog description text */
  description?: string;
  /** Custom content, rendered after (or instead of) the description.
   *  Without `description`, give the element that describes the dialog `id="dsco-dialog-description"`;
   *  the panel's `aria-describedby` points at it. */
  customContent?: ReactNode;
  /** Custom bottom content, rendered after the actions row */
  customBottomContent?: ReactNode;
  /** Primary button props, spread on an MUI Button variant="contained" */
  primaryButtonProps: MuiButtonProps;
  /** Secondary button props, spread on an MUI Button variant="outlined"; the button renders only when these are passed */
  secondaryButtonProps?: MuiButtonProps;
  /** Button color: 'light' uses primary/secondary, 'dark' uses white. The panel does not change. */
  mode?: 'light' | 'dark';
  /** Marks the primary action destructive: the primary button and icon badge turn red, with either `mode`.
   *  A `color` in `primaryButtonProps` still overrides the button; the badge stays red. */
  destructive?: boolean;
  /** Custom class name, applied to the panel (the role="alertdialog" element) */
  className?: string;
  /** onClose handler, for the close button and for Escape pressed inside the top dialog. Without it there is no close button and Escape does nothing. A backdrop click never closes. */
  onClose?: () => void;
  /** Close button aria label; defaults to 'Close dialog' */
  closeLabel?: string;
  /** Icon shown in a badge on the panel's top edge */
  icon?: FontAwesomeV6IconProps;
  /** Image url, shown above the title */
  imageUrl?: string;
  /** Image alt text; the default '' marks the image decorative */
  imageAlt?: string;
  /** z-index for the overlay, set through --cdo-dialog-z-index; defaults to $zindex-modal-backdrop (1040). 0 is honored. */
  zIndex?: number;
}

/**
 * ###  Status: ```Ready for dev```
 *
 * Design System: Dialog on `CustomDialog`, with a title, description,
 * actions, and an optional icon badge or image.
 */
const Dialog: React.FunctionComponent<DialogProps> = ({
  title,
  description,
  primaryButtonProps,
  secondaryButtonProps,
  mode = 'light',
  destructive = false,
  className,
  customContent,
  customBottomContent,
  onClose,
  closeLabel = 'Close dialog',
  icon,
  imageUrl,
  imageAlt = '',
  zIndex,
  ...HTMLAttributes
}) => (
  <CustomDialog
    role="alertdialog"
    className={classnames(
      moduleStyles.dialog,
      destructive && moduleStyles.destructive,
      className,
    )}
    onClose={onClose}
    closeLabel={closeLabel}
    aria-label={title}
    zIndex={zIndex}
    {...HTMLAttributes}
  >
    <div className={moduleStyles.dialogTextSection}>
      {imageUrl && <img src={imageUrl} alt={imageAlt} />}
      <MuiTypography variant="h2" gutterBottom>
        {title}
      </MuiTypography>
      {description && (
        <MuiTypography
          id="dsco-dialog-description"
          className={moduleStyles.dialogContent}
          variant="body2"
          gutterBottom
        >
          {description}
        </MuiTypography>
      )}
      {customContent}
    </div>
    <div className={moduleStyles.dialogActionsSection}>
      {secondaryButtonProps && (
        <MuiButton
          variant="outlined"
          color={mode === 'light' ? 'secondary' : 'white'}
          {...secondaryButtonProps}
        />
      )}
      <MuiButton
        variant="contained"
        color={destructive ? 'error' : mode === 'light' ? 'primary' : 'white'}
        {...primaryButtonProps}
      />
    </div>
    {customBottomContent}

    {icon && (
      <FontAwesomeV6Icon {...icon} className={moduleStyles.dialogIcon} />
    )}
  </CustomDialog>
);

export default Dialog;
