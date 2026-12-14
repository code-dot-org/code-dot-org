// A Show code button. It opens a dialog that shows the JavaScript made from
// one scene's blocks, with a dropdown to pick another scene.

import Modal from '@code-dot-org/component-library/modal';
import classNames from 'classnames';
import React, {Suspense, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

import IconButtonWithTooltip from '@cdo/apps/lab2/views/components/IconButtonWithTooltip';
import {SceneMetadata} from '@cdo/apps/p5lab/spritelab/lab2/redux/spriteLab2Redux';

import SceneDropdown, {sceneDropdownButtonId} from './components/SceneDropdown';

import styles from './show-code.module.scss';

const TITLE = 'Show code';
const SCENE_ID_PREFIX = 'show-code-scene';

interface CodeProps {
  code: string;
}

const PlainCode: React.FunctionComponent<CodeProps> = ({code}) => <>{code}</>;

// Fetched when code is first shown, because it brings in the JavaScript
// parser.
const HighlightedCode = React.lazy<React.ComponentType<CodeProps>>(() =>
  import(
    /* webpackChunkName: "spriteLab2HighlightedCode" */
    // @ts-expect-error TS asks for a .js extension; the file is .tsx.
    './HighlightedCode'
  ).catch(() => ({default: PlainCode}))
);

interface ShowCodeProps {
  /** With one scene, the dialog has no scene dropdown. */
  scenes: SceneMetadata[];
  /** The scene shown when the dialog opens. */
  activeSceneId: string | null;
  /** The JavaScript a scene's blocks produce, or null when it could not be
      made. */
  codeForScene: (sceneId: string) => string | null;
}

/** What the open dialog shows. */
interface Shown {
  sceneId: string;
  code: string | null;
  // The element the dialog is drawn into: the nearest one around the button
  // that sets a theme. A dialog drawn beside the button stays in the
  // button's layer, and its backdrop cannot cover a page header that is
  // layered above it.
  host: Element;
}

const ShowCode: React.FunctionComponent<ShowCodeProps> = ({
  scenes,
  activeSceneId,
  codeForScene,
}) => {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const show = (sceneId: string) =>
    setShown({
      sceneId,
      code: codeForScene(sceneId),
      host: triggerRef.current?.closest('[data-theme]') ?? document.body,
    });
  const open = () => {
    const sceneId =
      scenes.find(scene => scene.id === activeSceneId)?.id ?? scenes[0]?.id;
    if (sceneId) {
      show(sceneId);
    }
  };
  const pick = (sceneId: string) => {
    show(sceneId);
    // The picked entry is removed when its menu closes, and focus would be
    // lost with it.
    document.getElementById(sceneDropdownButtonId(SCENE_ID_PREFIX))?.focus();
  };
  const close = () => setShown(null);
  const code = shown?.code?.trim();
  return (
    <span ref={triggerRef} className={styles.trigger}>
      <IconButtonWithTooltip
        id="spritelab2-show-code"
        label={TITLE}
        icon={{iconName: 'circle-info', iconStyle: 'solid'}}
        variant="text"
        color="tertiary"
        size="small"
        tooltipDirection="onBottom"
        hideTooltipTail
        onClick={open}
      />
      {shown &&
        createPortal(
          <Modal
            title={TITLE}
            className={styles.dialog}
            customContent={
              <div className={styles.body}>
                <p id="dsco-dialog-description" className={styles.intro}>
                  The blocks you put together can also be shown in JavaScript,
                  the world's most widely used coding language.
                </p>
                {scenes.length > 1 && (
                  <SceneDropdown
                    idPrefix={SCENE_ID_PREFIX}
                    scenes={scenes}
                    activeSceneId={shown.sceneId}
                    onSelectScene={pick}
                  />
                )}
                {code ? (
                  // Code stays left to right on a right-to-left page.
                  <pre
                    className={classNames(styles.frame, styles.code)}
                    dir="ltr"
                    data-notranslate
                    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable so a keyboard can scroll long code
                    tabIndex={0}
                    role="region"
                    aria-label="JavaScript code"
                  >
                    <Suspense fallback={code}>
                      <HighlightedCode code={code} />
                    </Suspense>
                  </pre>
                ) : (
                  <p className={classNames(styles.frame, styles.noCode)}>
                    {shown.code === null
                      ? "We couldn't show this scene's code."
                      : 'This scene has no code yet.'}
                  </p>
                )}
              </div>
            }
            onClose={close}
            primaryButtonProps={{children: 'Got it', onClick: close}}
          />,
          shown.host
        )}
    </span>
  );
};

export default ShowCode;
