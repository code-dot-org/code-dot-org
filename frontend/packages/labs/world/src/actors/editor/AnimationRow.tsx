// An actor's animations, as a row under its picture (SIMPLE_INTERFACE.md,
// "Animations"; specs/ANIMATION_PLAN.md, step 5).
//
// Main first, and said to be the one it plays when it is made; then the
// rest, in the order the actor keeps them. Choosing one shows it in the
// picture above. Under the row, what can be done to the chosen one — loop
// it, say what it does at its end, rename it, delete it — and Add New
// Animation, a menu of what one may start as (`animationTemplates`).
//
// What an animation does at its end decides what playing it means
// (specs/ANIMATION_EDITOR_PLAN.md, steps 1 and 4): one that loops or stays
// becomes the actor's look on what it moves; any other plays over the look
// and goes back.
// Main is the look by its name, so it is not asked.
//
// A ROW THAT WRAPS, where the spec has a row that gives way to a dropdown
// and a modal once there is no room. An actor with more animations than a
// row holds is rare, and a second line of them is read as easily as the
// first.

import {Button, ListItemText, Menu, MenuItem, Typography} from '@mui/material';
import type {ChangeEvent} from 'react';
import {useState} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {MAIN_ANIMATION} from '../actorData';

import styles from './actorEditor.module.css';
import type {AnimationTemplate} from './animationTemplates';

export interface AnimationRowProps {
  /** Its animations' names, Main first. */
  names: readonly string[];
  /** The one chosen, if any. */
  selected: string | undefined;
  /** Whether the chosen one loops. */
  loop: boolean;
  /** Whether the chosen one holds its last key when it ends. */
  stays: boolean;
  onSelect: (name: string) => void;
  /** What a new animation may start as (`animationTemplates`). */
  templates: readonly AnimationTemplate[];
  onAdd: (template: AnimationTemplate) => void;
  onRename: (name: string) => void;
  onRemove: (name: string) => void;
  onLoop: (name: string, loop: boolean) => void;
  onStays: (name: string, stays: boolean) => void;
  isReadOnly: boolean;
}

export const AnimationRow = ({
  names,
  selected,
  loop,
  stays,
  templates,
  onSelect,
  onAdd,
  onRename,
  onRemove,
  onLoop,
  onStays,
  isReadOnly,
}: AnimationRowProps) => {
  const [addAt, setAddAt] = useState<HTMLElement | null>(null);
  // After the animations it adds to, or alone where there are none.
  const add = !isReadOnly && (
    <Button
      variant="outlined"
      color="secondary"
      size="small"
      aria-haspopup="menu"
      aria-expanded={addAt !== null}
      startIcon={<FontAwesomeV6Icon iconName="plus" iconStyle="solid" />}
      onClick={event => setAddAt(event.currentTarget)}
    >
      Add New Animation
    </Button>
  );
  return (
    <section className={styles.animations} aria-label="Animations">
      <Typography variant="body2" component="h3">
        Animations
      </Typography>
      {names.length === 0 ? (
        <Typography variant="body3" component="p" className={styles.note}>
          None yet. An animation is a picture that changes, or moves, over time.
        </Typography>
      ) : null}
      {names.length === 0 ? (
        add
      ) : (
        <ul className={styles.animationList}>
          {names.map(name => (
            <li key={name}>
              <Button
                variant={name === selected ? 'contained' : 'outlined'}
                color="secondary"
                size="small"
                aria-pressed={name === selected}
                onClick={() => onSelect(name)}
              >
                {name}
                {name === MAIN_ANIMATION && (
                  // Said, since a name alone does not say it.
                  <span className={styles.mainMark}> (when made)</span>
                )}
              </Button>
            </li>
          ))}
          {add && <li>{add}</li>}
        </ul>
      )}
      {selected && (
        <div className={styles.animationActions}>
          <Checkbox
            name={`animation-${selected}-loop`}
            label="Loop"
            checked={loop}
            disabled={isReadOnly}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onLoop(selected, event.target.checked)
            }
          />
          {selected !== MAIN_ANIMATION && (
            <Checkbox
              name={`animation-${selected}-stays`}
              label="Stays when it ends"
              // A loop has no end.
              checked={stays && !loop}
              disabled={isReadOnly || loop}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                onStays(selected, event.target.checked)
              }
            />
          )}
          {/* Main is what it plays when it is made, by that name: it is not
            renamed, and it goes by Looks like's "(drawn by its code)". */}
          {selected !== MAIN_ANIMATION && !isReadOnly && (
            <>
              <Button
                variant="text"
                size="small"
                onClick={() => onRename(selected)}
              >
                Rename
              </Button>
              <Button
                variant="text"
                size="small"
                onClick={() => onRemove(selected)}
              >
                Delete
              </Button>
            </>
          )}
        </div>
      )}
      {selected && selected !== MAIN_ANIMATION && (
        <Typography variant="body4" component="p" className={styles.note}>
          {loop
            ? `Playing ${selected} takes over what it moves, until another is played.`
            : stays
              ? `Playing ${selected} takes over what it moves, and is held where it ends.`
              : `${selected} plays over what the actor looks like, then puts back what it moved.`}
        </Typography>
      )}
      {addAt && (
        <Menu open anchorEl={addAt} onClose={() => setAddAt(null)}>
          {templates.map(template => (
            <MenuItem
              key={template.id}
              onClick={() => {
                setAddAt(null);
                onAdd(template);
              }}
            >
              <ListItemText
                primary={template.name}
                secondary={template.about}
              />
            </MenuItem>
          ))}
        </Menu>
      )}
    </section>
  );
};

export default AnimationRow;
