// The layer strip: the World's layers, front at the top
// (specs/WORLD_LAYERS_PLAN.md).
//
// The strip says which layers there are and which is SELECTED — the one a new
// placement lands on. A layer's background, effects, name and depth are on
// its page, which the Properties button opens. Adding, moving and removing a
// layer change the World, and so every scene. Front at the top, because that is
// how a stack reads; the World keeps them back to front, since that is the
// order they are drawn in.

import {Typography} from '@mui/material';

import {IconAction} from './IconAction';
import styles from './sceneEditor.module.css';
import {DEFAULT_LAYER, layerName, type WorldLayerDoc} from './sceneModel';

export interface LayerPanelProps {
  /** Back to front, as the World holds them. */
  layers: readonly WorldLayerDoc[];
  selected: string;
  onSelect: (id: string) => void;
  /** Open the selected layer's page. */
  onProperties: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  /** +1 is nearer the front, −1 nearer the back. */
  onMove: (id: string, by: 1 | -1) => void;
  isReadOnly: boolean;
}

export const LayerPanel = ({
  layers,
  selected,
  onSelect,
  onProperties,
  onAdd,
  onRemove,
  onMove,
  isReadOnly,
}: LayerPanelProps) => {
  const at = layers.findIndex(layer => layer.id === selected);
  return (
    <div
      className={styles.layers}
      data-testid="layer-panel"
      data-callout="scene.layers"
    >
      <Typography variant="subtitle2" component="span">
        Layers
      </Typography>
      <Typography
        variant="body4"
        component="span"
        className={styles.inspectorNote}
      >
        New actors go on the selected layer. Every scene has the same layers.
      </Typography>
      <ul className={styles.layerList} aria-label="Layers, front first">
        {layers
          .slice()
          .reverse()
          .map(layer => (
            <li key={layer.id}>
              <button
                type="button"
                className={styles.layerRow}
                aria-pressed={layer.id === selected}
                onClick={() => onSelect(layer.id)}
              >
                {layerName(layer)}
              </button>
            </li>
          ))}
      </ul>
      {/* Icons, named in words for a reader and a pointer's tooltip, as
          the inspector's actions are (`IconAction`). */}
      <div className={styles.layerActions}>
        <IconAction
          label="Layer properties"
          icon="sliders"
          onClick={() => onProperties(selected)}
          disabled={at < 0}
        />
        <IconAction
          label="Add layer"
          icon="plus"
          onClick={onAdd}
          disabled={isReadOnly}
        />
        <IconAction
          label="Move layer forward"
          icon="arrow-up"
          onClick={() => onMove(selected, 1)}
          disabled={isReadOnly || at < 0 || at === layers.length - 1}
        />
        <IconAction
          label="Move layer back"
          icon="arrow-down"
          onClick={() => onMove(selected, -1)}
          disabled={isReadOnly || at <= 0}
        />
        <IconAction
          label="Remove layer"
          icon="trash"
          onClick={() => onRemove(selected)}
          // The default cannot go: an actor with no layer is on it.
          disabled={isReadOnly || selected === DEFAULT_LAYER}
        />
      </div>
    </div>
  );
};

export default LayerPanel;
