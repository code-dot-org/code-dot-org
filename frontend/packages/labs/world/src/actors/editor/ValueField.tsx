// One value in the Actor Editor's panel: a field shaped for its type, which
// says what was typed when it is left (specs/ACTOR_EDITOR_PLAN.md, step 4).
//
// The Map Editor's inspector's fields, for an actor (`mapEditor/MapStage`):
// a box for a truth value, the dial for an angle, the dial and arrow grid for
// a vector, two numbers for a point, a swatch for a color, and text for the
// rest. What is typed is kept until the field is left or
// Enter is pressed, so a half-typed number is not written.

import {useEffect, useState, type ChangeEvent, type KeyboardEvent} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import TextField from '@code-dot-org/component-library/textField';

import {AngleInput} from '../../mapEditor/AngleInput';
import {VectorInput} from '../../mapEditor/VectorInput';
import {parseVectorText, vectorText} from '../../mapEditor/worldProperties';

import styles from './actorEditor.module.css';

export interface ValueFieldProps {
  /** Unique in the panel: what the field is named by. */
  name: string;
  label: string;
  type: string;
  /** What it holds now, as text. */
  value: string;
  onValue: (text: string) => void;
  isReadOnly: boolean;
  /** The project's pictures, by file name, which a picture is one of. */
  pictures?: readonly string[];
}

const blurOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === 'Enter') {
    (event.target as HTMLInputElement).blur();
  }
};

export const ValueField = ({
  name,
  label,
  type,
  value,
  onValue,
  isReadOnly,
  pictures = [],
}: ValueFieldProps) => {
  const [draft, setDraft] = useState(value);
  // What the file says, once it says something else.
  useEffect(() => setDraft(value), [value]);
  const commit = (text: string) => {
    if (text !== value) {
      onValue(text);
    }
  };

  if (type === 'boolean') {
    return (
      <Checkbox
        name={name}
        label={label}
        checked={value === 'true'}
        disabled={isReadOnly}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onValue(event.target.checked ? 'true' : 'false')
        }
      />
    );
  }
  if (type === 'angle') {
    const held = Number(value);
    return (
      <AngleInput
        name={name}
        label={label}
        value={Number.isFinite(held) ? held : 0}
        disabled={isReadOnly}
        onChange={degrees => onValue(String(degrees))}
      />
    );
  }
  if (type === 'vector') {
    return (
      <VectorInput
        name={name}
        label={label}
        value={parseVectorText(value) ?? {x: 0, y: 0}}
        disabled={isReadOnly}
        onChange={next => onValue(vectorText(next))}
      />
    );
  }
  if (type === 'point') {
    const at = parseVectorText(draft) ?? parseVectorText(value) ?? {x: 0, y: 0};
    return (
      <div className={styles.pair}>
        {(['x', 'y'] as const).map(axis => (
          <TextField
            key={axis}
            name={`${name}-${axis}`}
            label={`${label} ${axis.toUpperCase()}`}
            inputType="number"
            size="s"
            value={String(at[axis])}
            disabled={isReadOnly}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setDraft(
                vectorText({...at, [axis]: Number(event.target.value) || 0}),
              )
            }
            onBlur={() => commit(draft)}
            onKeyDown={blurOnEnter}
          />
        ))}
      </div>
    );
  }
  if (type === 'picture') {
    // One of the project's pictures, as `set sprite` names one; and the one
    // it holds, if the project no longer has it, so the field never says
    // otherwise.
    return (
      <SimpleDropdown
        name={name}
        labelText={label}
        size="s"
        disabled={isReadOnly}
        selectedValue={value}
        items={[
          {value: '', text: '(none)'},
          ...pictures.map(file => ({value: file, text: file})),
          ...(value && !pictures.includes(value) ? [{value, text: value}] : []),
        ]}
        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
          onValue(event.target.value)
        }
      />
    );
  }
  if (type === 'color') {
    return (
      <label className={styles.color}>
        <span>{label}</span>
        <input
          type="color"
          name={name}
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
          disabled={isReadOnly}
          onChange={event => onValue(event.target.value)}
        />
      </label>
    );
  }
  return (
    <TextField
      name={name}
      label={label}
      inputType={type === 'number' ? 'number' : 'text'}
      size="s"
      value={draft}
      disabled={isReadOnly}
      onChange={(event: ChangeEvent<HTMLInputElement>) =>
        setDraft(event.target.value)
      }
      onBlur={() => commit(draft)}
      onKeyDown={blurOnEnter}
    />
  );
};
