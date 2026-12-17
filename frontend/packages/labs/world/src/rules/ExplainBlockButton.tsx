// "How does this work?" beside the selected block, while it has a rule behind
// it (specs/HOW_IT_WORKS.md). Drawn on the page, over the workspace, so the
// block is not redrawn wider when it is selected.

import {Button, IconButton, Tooltip} from '@mui/material';
import {useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {
  type ExplainedSelection,
  explainSelected,
  selectionNow,
  subscribeSelection,
} from './explainBlockMenu';
import styles from './howItWorks.module.css';

/** Roughly its size, and the gap kept from the block. */
const WIDE = 200;
const HIGH = 34;
const GAP = 8;
const SMALL = 36;
const SAID = 'How does this work?';

// Pressing takes no focus: the workspace keeping it keeps the block selected,
// and so this button, until the click lands.
const keepsFocus = {
  onPointerDown: (event: {preventDefault(): void}) => event.preventDefault(),
  onMouseDown: (event: {preventDefault(): void}) => event.preventDefault(),
};

/** Where the button goes for a block: beside it in words, as a book, or above. */
export const placeOf = (
  selected: ExplainedSelection,
): 'words' | 'book' | 'above' => {
  const room = selected.within.right - selected.right - GAP;
  return room >= WIDE ? 'words' : room >= SMALL ? 'book' : 'above';
};

export const ExplainBlockButton = () => {
  const selected = useSyncExternalStore(subscribeSelection, selectionNow);
  if (!selected) {
    return null;
  }
  // Beside the block's first row, said in words; only the book where the
  // workspace has room for no more; above it where it has room for neither.
  const {within} = selected;
  const place = placeOf(selected);
  const book = <FontAwesomeV6Icon iconName="book" iconStyle="solid" />;
  return createPortal(
    <div
      className={styles.selectionButton}
      style={
        place === 'above'
          ? {
              left: Math.max(
                within.left + 4,
                Math.min(selected.left, within.right - WIDE),
              ),
              top: Math.max(selected.top - HIGH, within.top + 4),
            }
          : {left: selected.right + GAP, top: selected.top + 4}
      }
    >
      {place === 'book' ? (
        <Tooltip title={SAID}>
          <IconButton
            size="small"
            className={styles.selectionBook}
            aria-label={SAID}
            aria-haspopup="dialog"
            {...keepsFocus}
            onClick={() => explainSelected(selected.type)}
          >
            {book}
          </IconButton>
        </Tooltip>
      ) : (
        <Button
          variant="contained"
          size="small"
          startIcon={book}
          aria-haspopup="dialog"
          {...keepsFocus}
          onClick={() => explainSelected(selected.type)}
        >
          {SAID}
        </Button>
      )}
    </div>,
    document.body,
  );
};
