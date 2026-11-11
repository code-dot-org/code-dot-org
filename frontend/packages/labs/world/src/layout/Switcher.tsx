// A mode's pages, to move between: the dialog a header's name opens
// (specs/SHELL_PLAN.md, step 4 and "Modes").
//
// Sections of tiles, each a page's picture over its name, with a way to add
// one at the foot of each. One with no picture yet shows its section's icon
// on a plain tile. Pages where a picture says little are a list instead,
// each row a small picture, or its section's icon, beside the name.

import {Button, Typography} from '@mui/material';
import {useState, type ReactNode} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './switcher.module.css';

export interface SwitcherItem {
  fileId: string;
  name: string;
  /** What it looks like, as an image URL, when there is one to show. */
  picture?: string;
}

export interface SwitcherSection {
  title: string;
  /** The Font Awesome icon a tile with no picture shows. */
  icon: string;
  items: readonly SwitcherItem[];
  /** Rows of names instead of tiles, a small picture before each. */
  list?: boolean;
  /**
   * In a list, what to draw over the picture of the row pointed at or
   * focused, in its place: an effect running, where the picture is its first
   * frame. Drawn for one row at a time.
   */
  live?: (item: SwitcherItem) => ReactNode;
  /** The ways to add one, at the section's foot. */
  adds?: readonly SwitcherAdd[];
}

export interface SwitcherAdd {
  label: string;
  /** A Font Awesome icon; a plus when none is given. */
  icon?: string;
  onAdd: () => void;
}

export interface SwitcherProps {
  title: string;
  sections: readonly SwitcherSection[];
  /** The one open now, which is marked and closes the dialog when chosen. */
  currentId?: string;
  onOpen: (fileId: string) => void;
  onClose: () => void;
  isReadOnly: boolean;
}

export const Switcher = ({
  title,
  sections,
  currentId,
  onOpen,
  onClose,
  isReadOnly,
}: SwitcherProps) => {
  const [pointed, setPointed] = useState<string | null>(null);
  const leave = (fileId: string) =>
    setPointed(at => (at === fileId ? null : at));
  return (
    <Dialog
      // A place to choose from, not an alert (`RulesInPlayDialog`).
      role="dialog"
      title={title}
      onClose={onClose}
      closeLabel="Close"
      primaryButtonProps={{children: 'Done', onClick: onClose}}
      customContent={
        <div className={styles.body}>
          {sections.map(section => (
            <section
              key={section.title}
              className={styles.section}
              aria-label={section.title}
            >
              {/* A lone section is the dialog's whole subject, already its title. */}
              {sections.length > 1 && (
                <Typography
                  variant="h4"
                  component="h3"
                  className={styles.heading}
                >
                  {section.title}
                </Typography>
              )}
              <ul className={section.list ? styles.rows : styles.places}>
                {section.items.map(item => (
                  <li key={item.fileId}>
                    <button
                      type="button"
                      className={section.list ? styles.row : styles.place}
                      aria-current={
                        item.fileId === currentId ? 'page' : undefined
                      }
                      onClick={() =>
                        item.fileId === currentId
                          ? onClose()
                          : onOpen(item.fileId)
                      }
                      onMouseEnter={() => setPointed(item.fileId)}
                      onMouseLeave={() => leave(item.fileId)}
                      onFocus={() => setPointed(item.fileId)}
                      onBlur={() => leave(item.fileId)}
                    >
                      {/* The name says which; the picture is to know it by. */}
                      <span
                        className={
                          !section.list
                            ? styles.picture
                            : item.picture
                              ? styles.thumb
                              : styles.icon
                        }
                      >
                        {item.picture ? (
                          <img src={item.picture} alt="" />
                        ) : (
                          <FontAwesomeV6Icon
                            iconName={section.icon}
                            iconStyle="solid"
                          />
                        )}
                        {section.list &&
                          item.picture &&
                          pointed === item.fileId &&
                          section.live?.(item)}
                      </span>
                      <span>{item.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!isReadOnly && section.adds?.length ? (
                <div className={styles.adds}>
                  {section.adds.map(add => (
                    <Button
                      key={add.label}
                      variant="text"
                      size="small"
                      startIcon={
                        <FontAwesomeV6Icon
                          iconName={add.icon ?? 'plus'}
                          iconStyle="solid"
                        />
                      }
                      onClick={add.onAdd}
                    >
                      {add.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </section>
          ))}
        </div>
      }
    />
  );
};
