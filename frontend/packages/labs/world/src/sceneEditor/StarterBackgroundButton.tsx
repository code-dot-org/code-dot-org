// A scene's background in a starter level, as a button that says it and opens
// a chooser: a color, the project's own pictures, then every stock background
// (specs/STARTER_MODE_PLAN.md). A stock one is put in the project the first
// time it is chosen.

import {Button, Typography} from '@mui/material';
import {useState} from 'react';
import {createPortal} from 'react-dom';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {requestStockBackground} from '../appearance/appearanceImport';
import shelf from '../appearance/backgroundLibraryDialog.module.css';
import {BACKGROUNDS_FOLDER} from '../appearance/backgroundsFolder';
import {backgroundFileName, stockBackgrounds} from '../appearance/stock';
import {useProjectImages} from '../appearance/useProjectImages';
import {label} from '../blockly/label';
import {requestFileAct} from '../files/fileActs';
import {useWorldSources} from '../files/useWorldSources';

import styles from './sceneEditor.module.css';
import {useAfterImport} from './useAfterImport';

const stem = (file: string) => file.replace(/\.[^.]+$/, '');

/** What a background is called: a stock one by its name, another by its file. */
const nameOf = (file: string): string =>
  stockBackgrounds().find(one => backgroundFileName(one.id) === file)?.name ??
  label(stem(file));

export interface StarterBackgroundButtonProps {
  /** The picture the scene shows, by file name; '' for a color. */
  current: string;
  /** The project's backgrounds, by file name. */
  backgrounds: readonly string[];
  /** Show a picture, or '' for the color. */
  onChoose: (file: string) => void;
}

interface Tile {
  /** The file name; '' is the color. */
  file: string;
  name: string;
  url?: string;
  /** A stock background the project does not hold yet, by id. */
  fetch?: string;
}

const Chooser = ({
  current,
  backgrounds,
  onChoose,
  onClose,
}: StarterBackgroundButtonProps & {onClose: () => void}) => {
  const {currentSources} = useWorldSources();
  const images = useProjectImages(currentSources.source);
  const [chosen, setChosen] = useState(current);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  // The builder's dialog opens under this one, so this one steps aside for it.
  const [away, setAway] = useState(false);
  const importThen = useAfterImport(backgrounds, file => {
    onChoose(file);
    onClose();
  });

  const stock = stockBackgrounds();
  const stockFiles = new Set(stock.map(one => backgroundFileName(one.id)));
  const tiles: Tile[] = [
    {file: '', name: 'Color'},
    // The learner's own first: what they drew or uploaded is what they came for.
    ...backgrounds
      .filter(file => !stockFiles.has(file))
      .map(file => ({file, name: nameOf(file), url: images[file]?.src})),
    ...stock.map(one => {
      const file = backgroundFileName(one.id);
      return {
        file,
        name: one.name,
        url: one.url,
        ...(backgrounds.includes(file) ? {} : {fetch: one.id}),
      };
    }),
  ];

  const take = (tile: Tile | undefined) => {
    if (!tile || busy) {
      return;
    }
    if (!tile.fetch) {
      onChoose(tile.file);
      onClose();
      return;
    }
    setFailure(undefined);
    setBusy(true);
    importThen(
      () =>
        requestStockBackground(tile.fetch!).catch((error: unknown) => {
          setBusy(false);
          setFailure(error instanceof Error ? error.message : String(error));
          return undefined;
        }),
      undefined,
    );
  };

  if (away) {
    return null;
  }
  return (
    <Dialog
      role="dialog"
      title="Choose a background"
      description="A background is drawn behind everything in the scene."
      onClose={onClose}
      closeLabel="Close"
      primaryButtonProps={{
        children: busy ? 'Adding…' : 'Choose',
        disabled: busy,
        onClick: () => take(tiles.find(tile => tile.file === chosen)),
      }}
      secondaryButtonProps={{children: 'Cancel', onClick: onClose}}
      customContent={
        <div className={shelf.body}>
          <div className={styles.starterBackgroundMakes}>
            <Button
              variant="outlined"
              color="secondary"
              size="small"
              startIcon={
                <FontAwesomeV6Icon iconName="upload" iconStyle="solid" />
              }
              onClick={() =>
                void requestFileAct({act: 'upload', folder: BACKGROUNDS_FOLDER})
              }
            >
              Upload…
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              size="small"
              startIcon={
                <FontAwesomeV6Icon
                  iconName="wand-magic-sparkles"
                  iconStyle="solid"
                />
              }
              onClick={() => {
                setAway(true);
                importThen(
                  () =>
                    requestFileAct({
                      act: 'build',
                      folder: BACKGROUNDS_FOLDER,
                      answer: 'name',
                    }).then(kept => {
                      if (!kept) {
                        setAway(false);
                      }
                      return kept;
                    }),
                  undefined,
                );
              }}
            >
              Build from words…
            </Button>
          </div>
          <ul className={shelf.shelf}>
            {tiles.map(tile => (
              <li key={tile.file}>
                <button
                  type="button"
                  className={
                    tile.file === chosen
                      ? `${shelf.tile} ${shelf.tileChosen}`
                      : shelf.tile
                  }
                  aria-pressed={tile.file === chosen}
                  aria-label={tile.name}
                  title={tile.name}
                  onClick={() => setChosen(tile.file)}
                  onDoubleClick={() => take(tile)}
                >
                  {tile.url ? (
                    <img
                      className={shelf.thumb}
                      src={tile.url}
                      alt=""
                      loading="lazy"
                      draggable={false}
                    />
                  ) : (
                    <span className={styles.starterBackgroundWord}>
                      {tile.name}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {failure && (
            <Typography variant="body2" color="error">
              {failure}
            </Typography>
          )}
        </div>
      }
    />
  );
};

export const StarterBackgroundButton = (
  props: StarterBackgroundButtonProps,
) => {
  const [choosing, setChoosing] = useState(false);
  const said = props.current ? nameOf(props.current) : 'Color';
  return (
    <>
      <Typography variant="body4" component="span" aria-hidden>
        Background
      </Typography>
      <Button
        name="starter-background"
        variant="outlined"
        color="secondary"
        size="small"
        aria-haspopup="dialog"
        aria-label={`Background: ${said}`}
        onClick={() => setChoosing(true)}
      >
        {said}
      </Button>
      {choosing &&
        // On the body: the scene's bar is transformed, which would hold a fixed
        // dialog to the bar's own width.
        createPortal(
          <Chooser {...props} onClose={() => setChoosing(false)} />,
          document.body,
        )}
    </>
  );
};
