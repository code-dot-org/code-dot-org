// An effect's section in the Actor Editor, moved by its grip: dragged with a
// pointer (dnd-kit), or one place at a time with the arrow keys.

import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {IconButton} from '@mui/material';
import {
  useLayoutEffect,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import styles from './actorEditor.module.css';

/** The id of the words that say how a grip moves its effect. */
export const EFFECT_MOVE_HELP = 'actor-effect-move-help';

export interface SortableEffectProps
  extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** The effect's module path. */
  id: string;
  label: string;
  at: number;
  count: number;
  isReadOnly: boolean;
  /** Focus the grip when its place changes: it was moved by the keys. */
  refocus: boolean;
  /** Moved by the keys to a new place. */
  onMove: (to: number) => void;
  /** The section's contents, given the grip to put in its heading. */
  children: (grip: ReactNode) => ReactNode;
}

export const SortableEffect = ({
  id,
  label,
  at,
  count,
  isReadOnly,
  refocus,
  onMove,
  children,
  className,
  ...section
}: SortableEffectProps) => {
  const {
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({id, disabled: isReadOnly});
  const grip = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (refocus) {
      grip.current?.focus();
    }
  }, [at, refocus]);

  const onKey = (event: KeyboardEvent) => {
    const to =
      event.key === 'ArrowUp'
        ? at - 1
        : event.key === 'ArrowDown'
          ? at + 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? count - 1
              : undefined;
    if (to === undefined) {
      return;
    }
    event.preventDefault();
    if (to >= 0 && to < count && to !== at) {
      onMove(to);
    }
  };

  return (
    <section
      {...section}
      ref={setNodeRef}
      className={[className, isDragging ? styles.effectDragging : '']
        .filter(Boolean)
        .join(' ')}
      style={{transform: CSS.Translate.toString(transform), transition}}
    >
      {children(
        count > 1 && !isReadOnly ? (
          <IconButton
            ref={element => {
              setActivatorNodeRef(element);
              grip.current = element;
            }}
            size="small"
            className={styles.effectGrip}
            aria-label={`Move ${label}, ${at + 1} of ${count}`}
            aria-describedby={EFFECT_MOVE_HELP}
            {...listeners}
            onKeyDown={onKey}
          >
            <FontAwesomeV6Icon iconName="grip-vertical" iconStyle="solid" />
          </IconButton>
        ) : null,
      )}
    </section>
  );
};
