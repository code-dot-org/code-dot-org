import {useDropdownContext} from '@code-dot-org/component-library/common/contexts';
import {CustomDropdown} from '@code-dot-org/component-library/dropdown';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import {Button as MuiButton} from '@mui/material';
import classNames from 'classnames';
import React, {useEffect} from 'react';

import {SceneMetadata} from '@cdo/apps/p5lab/spritelab/lab2/redux/spriteLab2Redux';

import ScenePicture from '../ScenePicture';

import moduleStyles from '../sprite-lab2-view.module.scss';

const DEFAULT_ID_PREFIX = 'scene';

// CustomDropdown derives its element ids from this.
const dropdownName = (idPrefix: string): string => `${idPrefix}-dropdown`;

/** The id of the button that opens the scene menu. */
export const sceneDropdownButtonId = (idPrefix = DEFAULT_ID_PREFIX): string =>
  `${dropdownName(idPrefix)}-dropdown-button`;

/** The id of a scene's entry in the open menu. */
export const sceneMenuItemId = (
  sceneId: string,
  idPrefix = DEFAULT_ID_PREFIX
): string => `${idPrefix}-option-${sceneId}`;

interface SceneMenuProps {
  idPrefix: string;
  scenes: SceneMetadata[];
  activeSceneId: string | null;
  onSelectScene: (sceneId: string) => void;
  /** The options under the scenes, when offered. */
  onNewScene?: () => void;
  onManageScenes?: () => void;
  /** New scene and All scenes are off, with the reason on hover. */
  locked?: boolean;
  lockedReason?: string;
}

// Rendered inside the dropdown, where its context closes the menu.
const SceneMenu: React.FunctionComponent<SceneMenuProps> = ({
  idPrefix,
  scenes,
  activeSceneId,
  onSelectScene,
  onNewScene,
  onManageScenes,
  locked,
  lockedReason,
}) => {
  const {activeDropdownName, setActiveDropdownName} = useDropdownContext();
  const choose = (action: () => void) => () => {
    setActiveDropdownName('');
    action();
  };
  // The dropdown closes itself on a bubbled mousedown outside. Blockly stops
  // pointerdown at the workspace and cancels it, so neither reaches the
  // document and a click on the blocks leaves the menu open. Listen in the
  // capture phase, ahead of Blockly.
  useEffect(() => {
    const name = dropdownName(idPrefix);
    if (activeDropdownName !== name) {
      return;
    }
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest?.(`#${name}-dropdown`)) {
        setActiveDropdownName('');
      }
    };
    // Escape closes only this menu. The key is stopped here so that a dialog
    // around the dropdown does not close with it.
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setActiveDropdownName('');
        document.getElementById(sceneDropdownButtonId(idPrefix))?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    document.addEventListener('keydown', closeOnEscape, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress, true);
      document.removeEventListener('keydown', closeOnEscape, true);
    };
  }, [idPrefix, activeDropdownName, setActiveDropdownName]);
  const option = (text: string, icon: string, action: () => void) => (
    <li>
      <button
        type="button"
        className={moduleStyles.sceneMenuItem}
        disabled={locked}
        title={locked ? lockedReason : undefined}
        onClick={choose(action)}
      >
        <span className={moduleStyles.sceneMenuIcon}>
          <FontAwesomeV6Icon iconName={icon} iconStyle="solid" />
        </span>
        <span className={moduleStyles.sceneMenuName}>{text}</span>
      </button>
    </li>
  );
  return (
    <ul className={moduleStyles.sceneMenu} aria-label="Scenes">
      {scenes.map(scene => (
        <li key={scene.id}>
          <button
            type="button"
            id={sceneMenuItemId(scene.id, idPrefix)}
            aria-current={scene.id === activeSceneId ? 'true' : undefined}
            className={classNames(
              moduleStyles.sceneMenuItem,
              scene.id === activeSceneId && moduleStyles.sceneMenuItemActive
            )}
            onClick={choose(() => onSelectScene(scene.id))}
          >
            <ScenePicture
              src={scene.thumbnail}
              className={moduleStyles.sceneThumb}
            />
            <span className={moduleStyles.sceneMenuName}>{scene.name}</span>
          </button>
        </li>
      ))}
      {(onNewScene || onManageScenes) && (
        <li className={moduleStyles.sceneMenuDivider} role="presentation" />
      )}
      {onNewScene && option('New scene…', 'plus', onNewScene)}
      {onManageScenes && option('All scenes…', 'table-cells', onManageScenes)}
    </ul>
  );
};

export interface SceneDropdownProps {
  scenes: SceneMetadata[];
  activeSceneId: string | null;
  /** New scene and All scenes are off, with the reason on hover. */
  locked?: boolean;
  lockedReason?: string;
  allowCreate?: boolean;
  onSelectScene: (sceneId: string) => void;
  /** Starts a new scene, which the host names. */
  onNewScene?: () => void;
  /** Opens All scenes from the menu; left out, the menu has no such
      option. */
  onManageScenes?: () => void;
  /** Where the menu opens. */
  menuPlacement?: 'top' | 'bottom';
  /** The start of every element id. Two scene dropdowns on one page need
      different prefixes. */
  idPrefix?: string;
}

/**
 * A dropdown of the scenes with their pictures, the current one marked,
 * with New scene and All scenes at the foot when offered. With one scene
 * and nothing else to pick, it renders as a non-interactive label with the
 * same look.
 */
const SceneDropdown: React.FunctionComponent<SceneDropdownProps> = ({
  scenes,
  activeSceneId,
  locked = false,
  lockedReason,
  allowCreate = true,
  onSelectScene,
  onNewScene,
  onManageScenes,
  menuPlacement = 'bottom',
  idPrefix = DEFAULT_ID_PREFIX,
}) => {
  const active = scenes.find(scene => scene.id === activeSceneId);
  const label = (
    <>
      <ScenePicture
        src={active?.thumbnail}
        className={classNames(
          moduleStyles.sceneThumb,
          moduleStyles.sceneThumbSmall
        )}
      />
      <span className={moduleStyles.sceneTriggerName}>
        {active?.name ?? ''}
      </span>
    </>
  );
  const still =
    scenes.length === 1 && (locked || (!allowCreate && !onManageScenes));
  if (still) {
    return (
      <div className={moduleStyles.sceneDropdown}>
        <MuiButton
          variant="outlined"
          color="secondary"
          size="small"
          className={classNames(
            moduleStyles.sceneTrigger,
            moduleStyles.sceneTriggerStill
          )}
          aria-label={`Scene: ${active?.name ?? ''}`}
          disabled
        >
          {label}
        </MuiButton>
      </div>
    );
  }
  return (
    <CustomDropdown
      name={dropdownName(idPrefix)}
      className={moduleStyles.sceneDropdown}
      size="s"
      labelText="Scene"
      aria-label={`Scene: ${active?.name ?? ''}`}
      menuVerticalPlacement={menuPlacement}
      useMuiButtonAsTrigger
      triggerButtonProps={{
        variant: 'outlined',
        color: 'secondary',
        size: 'small',
        className: moduleStyles.sceneTrigger,
        children: (
          <>
            {label}
            <FontAwesomeV6Icon
              iconStyle="solid"
              iconName={menuPlacement === 'top' ? 'chevron-up' : 'chevron-down'}
            />
          </>
        ),
      }}
    >
      <SceneMenu
        idPrefix={idPrefix}
        scenes={scenes}
        activeSceneId={activeSceneId}
        onSelectScene={onSelectScene}
        onNewScene={allowCreate ? onNewScene : undefined}
        onManageScenes={onManageScenes}
        locked={locked}
        lockedReason={lockedReason}
      />
    </CustomDropdown>
  );
};

export default SceneDropdown;
