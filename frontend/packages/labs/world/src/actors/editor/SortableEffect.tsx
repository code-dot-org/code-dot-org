// An effect's section in the Actor Editor, dragged by its picture and name
// (dnd-kit). The keyboard and a single pointer move it with Move up and Move
// down, beside Open and Remove.

import type {DraggableSyntheticListeners} from '@dnd-kit/core';
import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import type {HTMLAttributes, ReactNode} from 'react';

import styles from './actorEditor.module.css';

/** What the part a pointer drags by takes. */
export interface EffectHandle {
  ref: (element: HTMLElement | null) => void;
  className: string;
  listeners: DraggableSyntheticListeners;
}

export interface SortableEffectProps
  extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** The effect's module path. */
  id: string;
  isReadOnly: boolean;
  /** The section's contents, given what its handle spreads onto itself. */
  children: (handle: EffectHandle) => ReactNode;
}

export const SortableEffect = ({
  id,
  isReadOnly,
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
  return (
    <section
      {...section}
      ref={setNodeRef}
      className={[className, isDragging ? styles.effectDragging : '']
        .filter(Boolean)
        .join(' ')}
      style={{transform: CSS.Translate.toString(transform), transition}}
    >
      {children({
        ref: setActivatorNodeRef,
        className: isReadOnly ? '' : styles.effectHandle,
        listeners,
      })}
    </section>
  );
};
