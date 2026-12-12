// One value in the Actor Editor's panel: a field shaped for its type, which
// says what was typed when it is left (specs/ACTOR_EDITOR_PLAN.md, step 4).
//
// The Scene Editor's inspector's fields, for an actor (`sceneEditor/SceneStage`):
// a box for a truth value, the dial for an angle, the dial and arrow grid for
// a vector, two numbers for a point, a swatch opening the lab's color picker
// for a color (`ColorField`), and text for the rest, and for a number with
// bounds a slider beside a small number. What is
// typed or dragged is kept until the field is left, Enter is pressed or the
// slider let go, so a half-typed number is not written.

import {Typography} from '@mui/material';
import {useEffect, useState, type ChangeEvent, type KeyboardEvent} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import SimpleDropdown from '@code-dot-org/component-library/dropdown/simpleDropdown';
import Slider from '@code-dot-org/component-library/slider';
import TextField from '@code-dot-org/component-library/textField';

import {ColorField} from '../../colorPicker/ColorField';
import {AngleInput} from '../../sceneEditor/AngleInput';
import {VectorInput} from '../../sceneEditor/VectorInput';
import {parseVectorText, vectorText} from '../../sceneEditor/worldProperties';

import styles from './actorEditor.module.css';
import {withinRange, type SettingRange} from './actorEdits';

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
  /** A number's bounds and step, which a slider shows. */
  range?: SettingRange;
  /** A color's opacity is chosen as well, and its value is `#rrggbbaa`. */
  alpha?: boolean;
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
  range,
  alpha = false,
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
            label={`${label} ${axis.toUpperCase()}`.trim()}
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
      <ColorField
        name={name}
        label={label}
        value={value}
        alpha={alpha}
        disabled={isReadOnly}
        onValue={onValue}
      />
    );
  }
  if (type === 'number' && range) {
    const held = Number(draft);
    const settle = (text: string) => {
      const typed = Number(text);
      const kept = Number.isFinite(typed)
        ? String(withinRange(typed, range))
        : value;
      setDraft(kept);
      commit(kept);
    };
    return (
      <div className={styles.ranged}>
        <Typography variant="body3" component="span" id={`${name}-label`}>
          {label}
        </Typography>
        <div className={styles.rangeRow}>
          <Slider
            name={`${name}-slider`}
            // Its own would name a label it draws only when given one.
            aria-labelledby={`${name}-label`}
            className={styles.rangeSlider}
            value={Number.isFinite(held) ? held : range.min}
            minValue={range.min}
            maxValue={range.max}
            step={range.step}
            hideValue
            disabled={isReadOnly}
            onChange={event => setDraft(event.target.value)}
            onPointerUp={() => commit(draft)}
            onKeyUp={() => commit(draft)}
            onBlur={() => commit(draft)}
          />
          <TextField
            name={name}
            aria-labelledby={`${name}-label`}
            className={styles.rangeNumber}
            inputType="number"
            size="s"
            min={range.min}
            max={range.max}
            step={range.step}
            value={draft}
            disabled={isReadOnly}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              setDraft(event.target.value)
            }
            onBlur={() => settle(draft)}
            onKeyDown={blurOnEnter}
          />
        </div>
      </div>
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
