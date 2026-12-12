// A layer's page: what this scene gives it, and what the World says about it
// (specs/WORLD_LAYERS_PLAN.md).
//
// Two owners on one page, said as two headings. The background is the scene's:
// another level shows another sky on the same layer. The name and how the
// layer moves with the camera are the World's, the same in every scene — a
// factor of `(0.2, 0)` is a far sky that shifts as the player walks and stays
// put when they jump. Its effects are the page's Effects tab.

import {Typography} from '@mui/material';
import type {ChangeEvent, KeyboardEvent} from 'react';
import {useState} from 'react';

import Checkbox from '@code-dot-org/component-library/checkbox';
import TextField from '@code-dot-org/component-library/textField';

import fields from '../formFields.module.css';

import {BackgroundField} from './BackgroundField';
import styles from './sceneEditor.module.css';
import {
  layerNameTaken,
  layerPageName,
  type SceneSlotDoc,
  type WorldLayerDoc,
} from './sceneModel';

export interface LayerInspectorProps {
  /** The World's layer. */
  layer: WorldLayerDoc;
  /** Every layer of the World, whose names this one's may not repeat. */
  layers: readonly WorldLayerDoc[];
  /** This scene's background for it. */
  background: SceneSlotDoc | undefined;
  /** The project's backgrounds, by file name. */
  backgrounds: readonly string[];
  /** A change to the World's layer: every scene's. */
  onChange: (change: Partial<Omit<WorldLayerDoc, 'id'>>) => void;
  onBackground: (change: Partial<SceneSlotDoc>) => void;
  /** Without its title, where what is above it already says. */
  hideHead?: boolean;
  isReadOnly: boolean;
}

const asNumber = (text: string, fallback: number): number => {
  const value = Number(text);
  return text.trim() !== '' && Number.isFinite(value) ? value : fallback;
};

export const LayerInspector = ({
  layer,
  layers,
  background,
  backgrounds,
  onChange,
  onBackground,
  hideHead = false,
  isReadOnly,
}: LayerInspectorProps) => {
  // What is being typed, committed on blur or Enter; the parent re-keys this
  // when the layer changes from outside.
  const [draft, setDraft] = useState<Record<string, string>>({
    name: layer.name ?? '',
    depth: String(layer.depth ?? 1),
  });
  const type = (key: string) => (event: ChangeEvent<HTMLInputElement>) =>
    setDraft(held => ({...held, [key]: event.target.value}));
  const blurOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      (event.target as HTMLInputElement).blur();
    }
  };
  // A layer is found by its name, so two may not share one.
  const nameTaken = layerNameTaken(
    layers,
    layer.id,
    draft.name.trim() || undefined,
  );
  const commitName = () => {
    if (!nameTaken) {
      onChange({name: draft.name.trim() || undefined});
    }
  };
  const commitDepth = () => {
    const depth = asNumber(draft.depth, 1);
    // Zero or less cannot be drawn; such a layer stays where it was.
    const kept = depth > 0 ? depth : (layer.depth ?? 1);
    setDraft(held => ({...held, depth: String(kept)}));
    onChange({depth: kept});
  };

  return (
    <div
      className={`${styles.inspector} ${fields.narrow}`}
      data-testid="layer-inspector"
    >
      {!hideHead && (
        <div className={styles.inspectorHead}>
          <Typography variant="subtitle2" component="span">
            {layerPageName(layer)}
          </Typography>
        </div>
      )}
      <Typography variant="subtitle2" component="h3">
        On this scene
      </Typography>
      <BackgroundField
        name="layer-background"
        slot={background}
        backgrounds={backgrounds}
        onChange={onBackground}
        isReadOnly={isReadOnly}
      />
      <Typography variant="subtitle2" component="h3">
        On every scene
      </Typography>
      <Typography
        variant="body4"
        component="p"
        className={styles.inspectorNote}
      >
        The layer is the World’s. Its name, depth and order are the same on
        every scene.
      </Typography>
      <TextField
        name="layer-name"
        label="Name"
        size="s"
        value={draft.name}
        disabled={isReadOnly}
        onChange={type('name')}
        errorMessage={nameTaken ? 'Another layer has this name.' : undefined}
        onBlur={commitName}
        onKeyDown={blurOnEnter}
      />
      <TextField
        name="layer-depth"
        label="Depth"
        helperMessage="1 is the game; 2 is twice as far, half the size and speed"
        inputType="number"
        size="s"
        value={draft.depth}
        disabled={isReadOnly}
        onChange={type('depth')}
        onBlur={commitDepth}
        onKeyDown={blurOnEnter}
      />
      <Checkbox
        name="layer-order"
        label="Lower in the view is in front"
        checked={layer.order === 'view'}
        disabled={isReadOnly}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          onChange({order: event.target.checked ? 'view' : undefined})
        }
      />
    </div>
  );
};

export default LayerInspector;
