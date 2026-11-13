// One property of an actor's own in the Actor Editor's Self group: where it
// starts, and an edit or a delete (specs/ACTOR_EDITOR_PLAN.md, step 6).
//
// Both are said in place rather than in a dialog. An edit is the same name
// and kind a new property is made with (`PropertyForm`). A rename rewrites
// every block that reads or sets the property, in every file, and a new kind
// starts it again (`selfProperties`); a delete first says which files' code
// uses it, since those blocks will name nothing afterwards.

import {Button, Typography} from '@mui/material';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import TextField from '@code-dot-org/component-library/textField';
import type {MultiFileSource} from '@code-dot-org/core/api';

import {fileLabel} from '../../files/fileLabel';
import type {ActorData, ActorProperty} from '../actorData';

import styles from './actorEditor.module.css';
import {setPropertyDefault, takesValue} from './actorEdits';
import {
  deletePropertyInProject,
  propertyUses,
  renameProblem,
  renameProperty,
  retypePropertyInProject,
} from './selfProperties';
import {ValueField} from './ValueField';

export interface SelfPropertyProps {
  property: ActorProperty;
  data: ActorData;
  fileId: string;
  modulePath: string;
  source: MultiFileSource;
  /** A change to this actor's file alone. */
  onEdit: (data: ActorData) => void;
  /** A change to the whole project: a rename reaches other files. */
  onProject: (source: MultiFileSource) => void;
  isReadOnly: boolean;
  /** The project's pictures, for a picture property's default. */
  pictures?: readonly string[];
  /**
   * The row is going: renamed, so it comes back under another name, or
   * deleted. Where focus goes next is the caller's, which outlives it.
   */
  onGone?: (renamedTo?: string) => void;
}

const capitalize = (text: string) =>
  text ? text[0].toUpperCase() + text.slice(1) : text;

/** The kinds a property of an actor's own may be. */
export const PROPERTY_KINDS = [
  'number',
  'string',
  'boolean',
  'color',
  'picture',
  'vector',
];

export interface PropertyFormProps {
  /** Names the fields: `self-new`, or `self-⟨name⟩`. */
  name: string;
  /** What the form is about, for its group's name: `New property`. */
  label: string;
  initialName: string;
  initialType: string;
  /** `Add`, or `Update`. */
  submit: string;
  /** Why the name will not do, or nothing. */
  problem: (name: string) => string | undefined;
  onSubmit: (name: string, type: string) => void;
  onCancel: () => void;
  /** The kinds offered, when not an actor's own (`PROPERTY_KINDS`). */
  kinds?: readonly string[];
  /** More to say about the property, between its kind and the buttons. */
  extra?: ReactNode;
}

/**
 * A property's name and kind, and the buttons that commit them: a new
 * property's, and an edit of one. In the name, Enter commits and Escape
 * cancels.
 */
export const PropertyForm = ({
  name,
  label,
  initialName,
  initialType,
  submit,
  problem,
  onSubmit,
  onCancel,
  kinds = PROPERTY_KINDS,
  extra,
}: PropertyFormProps) => {
  const [draft, setDraft] = useState(initialName);
  const [type, setType] = useState(initialType);
  // Said only once something is typed: an empty new form is not a mistake.
  const wrong = problem(draft);
  const shown = draft === initialName && !initialName ? undefined : wrong;
  const commit = () => {
    if (!wrong) {
      onSubmit(draft.trim(), type);
    }
  };
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  };
  return (
    <div className={styles.add} role="group" aria-label={label}>
      <TextField
        name={`${name}-name`}
        label="Name"
        size="s"
        value={draft}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          setDraft(event.target.value)
        }
        onKeyDown={keys}
        errorMessage={shown}
      />
      <SimpleDropdown
        name={`${name}-type`}
        labelText="Kind"
        size="s"
        selectedValue={type}
        items={kinds.map(kind => ({value: kind, text: kind}))}
        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
          setType(event.target.value)
        }
      />
      {extra}
      <div className={styles.acts}>
        <Button
          variant="outlined"
          color="secondary"
          size="small"
          disabled={Boolean(wrong)}
          onClick={commit}
        >
          {submit}
        </Button>
        <Button variant="text" size="small" data-cancel onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

export const SelfProperty = ({
  property,
  data,
  fileId,
  modulePath,
  source,
  onEdit,
  onProject,
  isReadOnly,
  pictures,
  onGone,
}: SelfPropertyProps) => {
  const [mode, setMode] = useState<'show' | 'edit' | 'delete'>('show');
  // Each mode draws the row anew, so focus is put where it belongs after:
  // into the name field, on Cancel, or back on the button that was pressed.
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string>();
  useEffect(() => {
    if (focus) {
      root.current?.querySelector<HTMLElement>(focus)?.focus();
      setFocus(undefined);
    }
  }, [focus]);
  const back = (from: 'edit' | 'delete') => {
    setMode('show');
    setFocus(`[data-act="${from}"]`);
  };
  if (mode === 'edit') {
    return (
      <div ref={root}>
        <PropertyForm
          name={`self-${property.name}`}
          label={`Edit ${property.name}`}
          initialName={property.name}
          initialType={property.type}
          submit="Update"
          problem={name =>
            name.trim() === property.name
              ? undefined
              : renameProblem(data, property.name, name)
          }
          onSubmit={(name, type) => {
            const renamed = name !== property.name;
            if (!renamed && type === property.type) {
              back('edit');
              return;
            }
            // The kind first, under the name the data still has.
            let next = retypePropertyInProject(
              source,
              fileId,
              property.name,
              type,
            );
            if (renamed) {
              next = renameProperty(
                next,
                fileId,
                modulePath,
                property.name,
                name,
              );
            }
            onProject(next);
            setMode('show');
            onGone?.(name);
          }}
          onCancel={() => back('edit')}
        />
      </div>
    );
  }

  if (mode === 'delete') {
    const uses = propertyUses(source, modulePath, property.name).map(id =>
      fileLabel(source.files[id]),
    );
    return (
      <div
        ref={root}
        className={styles.add}
        role="group"
        aria-label={`Delete ${property.name}`}
      >
        <Typography variant="body3" component="p" className={styles.note}>
          {uses.length
            ? `Delete ${property.name}? The code in ${uses.join(', ')} uses it, and will stop working where it does.`
            : `Delete ${property.name}? No code uses it.`}
        </Typography>
        <div className={styles.acts}>
          <Button
            variant="outlined"
            color="secondary"
            size="small"
            onClick={() => {
              onGone?.();
              onProject(
                deletePropertyInProject(
                  source,
                  fileId,
                  modulePath,
                  property.name,
                ),
              );
            }}
          >
            Delete
          </Button>
          <Button
            variant="text"
            size="small"
            data-cancel
            onClick={() => back('delete')}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div ref={root} className={styles.property}>
      <ValueField
        name={`self-${property.name}`}
        label={capitalize(property.name)}
        type={property.type}
        value={
          property.type === 'vector' || property.type === 'point'
            ? `${property.value ?? 0},${property.valueY ?? 0}`
            : (property.value ?? '')
        }
        isReadOnly={isReadOnly || !takesValue(property.type)}
        pictures={pictures}
        onValue={text => onEdit(setPropertyDefault(data, property.name, text))}
      />
      {!isReadOnly && (
        <div className={styles.acts}>
          <Button
            variant="text"
            size="extraSmall"
            aria-label={`Edit ${property.name}`}
            data-act="edit"
            onClick={() => {
              setMode('edit');
              setFocus('input');
            }}
          >
            Edit
          </Button>
          <Button
            variant="text"
            size="extraSmall"
            aria-label={`Delete ${property.name}`}
            data-act="delete"
            onClick={() => {
              setMode('delete');
              setFocus('[data-cancel]');
            }}
          >
            Delete
          </Button>
        </div>
      )}
    </div>
  );
};
