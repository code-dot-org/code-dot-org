// The last step: the actor's picture, large, and three ways to change it.
//
// Choosing and building come back here, so a built picture can still be
// edited, and an edit can still be swapped for a chosen one. Nothing is kept
// until the wizard makes the actor.

import {Button as MuiButton, Typography} from '@mui/material';
import type {CSSProperties} from 'react';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {AnimationPreview} from '../../appearance/AnimationPreview';
import {CellThumb} from '../../appearance/CellThumb';
import {BuildPicture} from '../../appearance/fromWords/BuildPicture';
import type {BuildKind} from '../../appearance/fromWords/sentences';
import type {GeneratedPicture} from '../../appearance/generatedPicture';
import type {StockAnimation} from '../../appearance/stock';
import PixelEditor from '../../imageEditor/PixelEditor';
import {cellStyle, type StockPicture} from '../stock/picture';

import styles from './actorCreator.module.css';
import type {ActorLook} from './actorLook';

/** Where the step is: its three buttons, or one of the places they lead. */
export type LookMode = 'home' | 'choose' | 'build' | 'edit';

/** A picture as the step can draw it. */
export type LookPicture =
  | {kind: 'image'; image: HTMLImageElement}
  | {kind: 'url'; picture: StockPicture}
  | {kind: 'animation'; animation: StockAnimation};

/** One picture from the library, which comes into the project when used. */
export interface LibraryPicture {
  /** Its stock id. */
  id: string;
  name: string;
  /** The file name it lands under. */
  fileName: string;
  url: string;
}

export interface LookStepProps {
  mode: LookMode;
  onMode: (mode: LookMode) => void;
  /** What it looks like now, or nothing for no picture. */
  showing?: LookPicture;
  /** The words for it, for the large picture's name. */
  showingName: string;
  /** The still to open the editor on, or nothing where there is none. */
  editable?: string;
  sprites: readonly string[];
  images: Record<string, HTMLImageElement>;
  animations: ReadonlyArray<{
    id: string;
    name: string;
    animation: StockAnimation;
  }>;
  library: readonly LibraryPicture[];
  /** Which tile is the current answer, for its pressed state. */
  chosen?: ActorLook;
  onChoose: (look: ActorLook, library?: LibraryPicture) => void;
  /** Whether a picture can be built from words here. */
  canBuild: boolean;
  buildKind: BuildKind;
  onBuildKind: (kind: BuildKind) => void;
  onBuilt: (picture?: GeneratedPicture) => void;
  onEdited: (dataUrl: string) => void;
  keepProblem?: string;
}

/** How large the picture is drawn at the step's top. */
const LARGE = 160;
/** How large a tile's picture is. */
const TILE = 56;

/** A picture fitted into a square `size` wide. */
export const Picture = ({
  picture,
  size,
}: {
  picture: LookPicture;
  size: number;
}) => {
  if (picture.kind === 'animation') {
    return <AnimationPreview animation={picture.animation} />;
  }
  if (picture.kind === 'image') {
    const {image} = picture;
    return (
      <CellThumb
        image={image}
        cell={{x: 0, y: 0, width: image.width, height: image.height}}
        scale={size / Math.max(image.width, image.height, 1)}
      />
    );
  }
  const cell = cellStyle(picture.picture);
  if (cell) {
    const scale = size / Math.max(cell.width, cell.height, 1);
    return (
      <span
        className={styles.cellBox}
        style={{width: cell.width * scale, height: cell.height * scale}}
      >
        <span
          className={styles.cellScaled}
          style={{...cell, transform: `scale(${scale})`} as CSSProperties}
        />
      </span>
    );
  }
  return (
    <img
      src={picture.picture.url}
      alt=""
      className={styles.pixelated}
      style={{maxWidth: size, maxHeight: size, width: size, height: size}}
    />
  );
};

const Tile = ({
  name,
  chosen,
  onClick,
  children,
}: {
  name: string;
  chosen: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <li>
    <MuiButton
      variant={chosen ? 'contained' : 'outlined'}
      color="secondary"
      className={styles.choice}
      aria-pressed={chosen}
      aria-label={name}
      title={name}
      onClick={onClick}
    >
      <span className={styles.picture}>{children}</span>
      <Typography
        component="span"
        variant="body4"
        color="inherit"
        className={styles.choiceName}
      >
        {name}
      </Typography>
    </MuiButton>
  </li>
);

export const LookStep = ({
  mode,
  onMode,
  showing,
  showingName,
  editable,
  sprites,
  images,
  animations,
  library,
  chosen,
  onChoose,
  canBuild,
  buildKind,
  onBuildKind,
  onBuilt,
  onEdited,
  keepProblem,
}: LookStepProps) => {
  if (mode === 'build') {
    return (
      <BuildPicture
        kind={buildKind}
        kinds={['character', 'object', 'block']}
        onKind={onBuildKind}
        onBuilt={onBuilt}
        onBack={() => onMode('home')}
        keepProblem={keepProblem}
      />
    );
  }

  if (mode === 'edit' && editable) {
    return (
      <div className={styles.editor}>
        <PixelEditor
          title={showingName}
          imageUrl={editable}
          onCommit={dataUrl => onEdited(dataUrl)}
        />
      </div>
    );
  }

  if (mode === 'choose') {
    const isChosen = (look: ActorLook) =>
      chosen?.kind === look.kind && chosen.value === look.value;
    return (
      <div className={styles.chooser}>
        {sprites.length + animations.length > 0 && (
          <section className={styles.chooserGroup}>
            <Typography variant="overline1" component="h3">
              Your pictures
            </Typography>
            <ul className={styles.choices} aria-label="Your pictures">
              {sprites.map(sprite => {
                const image = images[sprite];
                return (
                  <Tile
                    key={`sprite:${sprite}`}
                    name={sprite.replace(/\.[^.]+$/, '')}
                    chosen={isChosen({kind: 'sprite', value: sprite})}
                    onClick={() => onChoose({kind: 'sprite', value: sprite})}
                  >
                    {image && (
                      <Picture picture={{kind: 'image', image}} size={TILE} />
                    )}
                  </Tile>
                );
              })}
              {animations.map(one => (
                <Tile
                  key={`animation:${one.id}`}
                  name={one.name}
                  chosen={isChosen({kind: 'animation', value: one.id})}
                  onClick={() => onChoose({kind: 'animation', value: one.id})}
                >
                  <AnimationPreview animation={one.animation} />
                </Tile>
              ))}
            </ul>
          </section>
        )}
        {library.length > 0 && (
          <section className={styles.chooserGroup}>
            <Typography variant="overline1" component="h3">
              From our library
            </Typography>
            <ul className={styles.choices} aria-label="From our library">
              {library.map(one => (
                <Tile
                  key={`library:${one.id}`}
                  name={one.name}
                  chosen={isChosen({kind: 'sprite', value: one.fileName})}
                  onClick={() =>
                    onChoose({kind: 'sprite', value: one.fileName}, one)
                  }
                >
                  <Picture
                    picture={{kind: 'url', picture: {url: one.url}}}
                    size={TILE}
                  />
                </Tile>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className={styles.look}>
      <div
        className={styles.lookLarge}
        aria-label={`Looks like: ${showingName}`}
      >
        {showing ? (
          <Picture picture={showing} size={LARGE} />
        ) : (
          <Typography variant="body3" className={styles.abilityAbout}>
            No picture yet
          </Typography>
        )}
      </div>
      <div className={styles.lookActions}>
        <MuiButton
          variant="outlined"
          color="secondary"
          startIcon={<FontAwesomeV6Icon iconName="images" iconStyle="solid" />}
          onClick={() => onMode('choose')}
        >
          Choose an image
        </MuiButton>
        {canBuild && (
          <MuiButton
            variant="outlined"
            color="secondary"
            startIcon={
              <FontAwesomeV6Icon iconName="puzzle-piece" iconStyle="solid" />
            }
            onClick={() => onMode('build')}
          >
            Build an image
          </MuiButton>
        )}
        <MuiButton
          variant="outlined"
          color="secondary"
          disabled={!editable}
          startIcon={
            <FontAwesomeV6Icon iconName="paintbrush" iconStyle="solid" />
          }
          onClick={() => onMode('edit')}
        >
          Edit the image
        </MuiButton>
        {!editable && showing && (
          <Typography variant="body4" className={styles.abilityAbout}>
            Only a single picture can be edited here, not an animation.
          </Typography>
        )}
      </div>
    </div>
  );
};
