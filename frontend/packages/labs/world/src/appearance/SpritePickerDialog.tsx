// Choosing what to draw — by looking at it.
//
// One palette of everything the project can draw: its pictures, and its
// spritesheets taken apart into their cells. Not a list of file names, which is
// the one thing a name is bad at ("coinSpin.png" and "coin.png" are a letter
// apart and nothing alike), and not two questions — a picture, then which cell
// of it — when the learner is looking for one drawing and knows it on sight.
//
// So the tiles carry no text. The names are still there for a screen reader,
// and in a tooltip, because "which one was that" is a fair question to ask of a
// palette; they are simply not what the eye has to read to choose.
//
// The FIRST tiles are how you get more: the stock library, a blank one to draw
// on, a file off your own machine. A picture is a file in the project
// (appearance/importStock) and nothing here can draw one that is not — so the
// ways to more of them belong where you notice you want one, which is while you
// are looking at the ones you have.
//
// IT ANSWERS ONE QUESTION: "which drawing shall this use", where a press
// selects and the button confirms — a click that changed the drawing under you
// would make browsing them costly. It also answered "which picture shall I
// open", for the Sprites folder button, which is gone; a picture is opened
// from the look that shows it now (specs/SHELL_FINISH_PLAN.md).
//
// …AND THERE IS A FOURTH WAY TO MORE OF THEM, which is to describe one and
// have it drawn. A tile like the other three, opening a view of its own: a
// prompt and a picture big enough to judge do not fit under a palette
// (`appearance/generate/DescribePicture`). Offered only where something can
// draw and the caller can write what comes back, so a lab with neither looks
// like a lab without the feature.
//
// AND IT IS THE ONE DOOR THAT HAS TO ASK WHAT IT IS DRAWING. Every other place
// a picture is described knows from where it was opened — the backdrop shelf
// wants a backdrop — but this folder holds both kinds of sprite. The
// platformer's `player.png` is a thing with an outline and its `ground.png` is
// a surface that has to join up where copies meet, and a stone wall asked for
// as a thing comes back as a picture OF a wall, sitting on nothing. Nothing
// here can tell which was meant, so the panel asks
// (`appearance/generate/imagePrompts`).
//
// …AND A FIFTH, which is to build one from word chips: a sentence whose
// every filling was drawn ahead of time and published (`appearance/fromWords`).
// It needs nothing to draw, so it is offered wherever a picture can be kept.
//
// THE CONFIRM KEEPS IT, whichever question this is answering. Choosing a
// picture off the palette costs one press, so a drawn one wanting a second —
// under a button beside the one you were going to press anyway — is a picture
// that gets left behind, which is exactly how it was reported one dialog over.
// So `Done` keeps it and closes, and `Use this picture` keeps it and uses it.

import {Typography} from '@mui/material';
import {useEffect, useMemo, useRef, useState} from 'react';

import {MuiDialog as Dialog} from '@code-dot-org/component-library/dialog';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import type {Timeline} from '../engine/core/keyframes';
import {useRovingGrid} from '../layout/rovingGrid';

import {CellThumb} from './CellThumb';
import {BuildPicture} from './fromWords/BuildPicture';
import type {BuiltPicture} from './fromWords/buildPicture';
import {characterAnimations} from './fromWords/characterAnimations';
import type {BuildKind} from './fromWords/sentences';
import {DescribePicture} from './generate/DescribePicture';
import type {GeneratedPicture, ImageGenerator} from './generate/imageGenerator';
import type {ImageKind} from './generate/imagePrompts';
import {requestPictureKeep} from './pictureKeep';
import type {SheetFile} from './sheetFile';
import {sheetCells, type CellRect} from './sheetFrames';
import styles from './spritePickerDialog.module.css';

/** What was chosen: an image, and which cell of it when it is a sheet. */
export interface PickedSprite {
  sprite: string;
  /** The cell's index in reading order; absent for a whole picture. */
  cell?: number;
  /** The rectangle that index means, for a caller that stores rectangles. */
  rect?: CellRect;
  /** A built character's own, its Main among them, for a caller that writes them. */
  animations?: Record<string, Timeline>;
}

/** One tile of the palette. */
interface Tile extends PickedSprite {
  /** What identifies it among the tiles, and what a screen reader hears. */
  key: string;
  label: string;
  image: HTMLImageElement;
  /** The part of the image the tile shows: a cell, or all of it. */
  area: CellRect;
}

export interface SpritePickerDialogProps {
  /** What the dialog is called, when it is not choosing a drawing. */
  title?: string;
  description?: string;
  /** The project's image file names, in the order to offer them. */
  sprites: readonly string[];
  /** Those images, decoded — the editor already holds them for its canvases. */
  images: Record<string, HTMLImageElement>;
  /** Which are grids: a sheet is offered as its cells, not as a wide picture. */
  sheets: Record<string, SheetFile>;
  /** What is drawn now, so the palette can show which tile that is. */
  current?: PickedSprite;
  onPick: (picked: PickedSprite) => void;
  /** Go to the stock library instead — this dialog closes as that one opens. */
  onImport: () => void;
  /** Make a blank one to draw on. Absent leaves the tile out. */
  onNew?: () => void;
  /** Take one off this machine. Absent leaves the tile out. */
  onUpload?: () => void;
  /**
   * Where a described picture comes from, if anywhere.
   *
   * Absent leaves the tile out rather than offering one that fails
   * (`appearance/generate/imageGenerator`).
   */
  drawing?: ImageGenerator;
  /** Keep a drawn one — write it, and answer with its file name. */
  onKeep?: (picture: GeneratedPicture) => Promise<string | undefined>;
  onCancel: () => void;
}

/** How wide a tile is drawn, in pixels. Tall art is fitted inside it. */
const TILE = 56;

/**
 * What this folder can be asked for, in the order the question is put.
 *
 * No backdrop among them: a backdrop is a backdrop because it is in
 * `backgrounds/`, and one drawn here would land in `sprites/` and be a sprite
 * (`appearance/backgroundsFolder`).
 */
const DRAWABLE: readonly ImageKind[] = ['thing', 'surface'];

/** What a sprite can be built as; a place is a backdrop's. */
const BUILDABLE: readonly BuildKind[] = ['character', 'object', 'block'];

/** A kept picture as chosen: a strip in the frame it stands in. */
const pickedFrom = (file: string, picture?: BuiltPicture): PickedSprite =>
  picture?.cell === undefined
    ? {sprite: file}
    : {
        sprite: file,
        cell: picture.standing ?? 0,
        rect: {
          x: (picture.standing ?? 0) * picture.cell,
          y: 0,
          width: picture.cell,
          height: picture.cell,
        },
        animations: characterAnimations(file, picture.cell),
      };

export const SpritePickerDialog = ({
  title = 'Choose a picture',
  description = 'Everything we can draw!',
  sprites,
  images,
  sheets,
  current,
  onPick,
  onImport,
  onNew,
  onUpload,
  drawing,
  onKeep: keeper,
  onCancel,
}: SpritePickerDialogProps) => {
  // A picker with no keep of its own asks the host's (`appearance/pictureKeep`).
  const onKeep = keeper ?? requestPictureKeep;
  const tiles = useMemo((): Tile[] => {
    const out: Tile[] = [];
    for (const sprite of sprites) {
      const image = images[sprite];
      if (!image) {
        continue; // not decoded yet: it appears when it arrives
      }
      const cells = sheetCells(image, sheets[sprite]);
      if (cells.length <= 1) {
        out.push({
          key: sprite,
          label: sprite,
          sprite,
          image,
          area: {x: 0, y: 0, width: image.width, height: image.height},
        });
        continue;
      }
      cells.forEach((rect, index) => {
        out.push({
          key: `${sprite}#${index}`,
          // An `aria-label`/`title`, so it is a string rather than markup:
          // the sprite's file name cannot be fenced off the way it would be in
          // a sentence made of nodes.
          label: `${sprite}, cell ${index + 1}`,
          sprite,
          cell: index,
          rect,
          image,
          area: rect,
        });
      });
    }
    return out;
  }, [sprites, images, sheets]);

  /** What a tile means, without the parts that were only for drawing it. */
  const chose = (tile: Tile): PickedSprite => ({
    sprite: tile.sprite,
    cell: tile.cell,
    rect: tile.rect,
  });

  const keyOf = (picked: PickedSprite | undefined) =>
    picked === undefined
      ? ''
      : picked.cell === undefined
        ? picked.sprite
        : `${picked.sprite}#${picked.cell}`;

  // Selecting then confirming, like the lab's other pickers: a click that
  // changed the drawing under you would make browsing them costly.
  const [chosen, setChosen] = useState(keyOf(current));
  const picked = tiles.find(tile => tile.key === chosen);

  // The dialog's own first focus is the first action; the picture it holds now
  // may decode later, and takes focus only if the learner has not moved on.
  const {
    listRef: palette,
    listProps,
    itemProps,
  } = useRovingGrid<HTMLUListElement>(
    tiles.map(tile => tile.key),
    keyOf(current),
  );
  const holding = useRef<HTMLButtonElement>(null);
  const focusPlaced = useRef(false);
  useEffect(() => {
    const first = palette.current?.querySelector('button');
    const at = document.activeElement;
    if (
      !focusPlaced.current &&
      holding.current &&
      (at === first || at === document.body || at === null)
    ) {
      holding.current.focus();
      focusPlaced.current = true;
    }
  }, [tiles]);

  /** Whether the palette has been given over to describing one. */
  const [describing, setDescribing] = useState(false);
  /** Whether it has been given over to building one from words. */
  const [building, setBuilding] = useState(false);
  const [buildKind, setBuildKind] = useState<BuildKind>('character');
  /** A picture drawn and not yet written, which the confirm writes. */
  const [pending, setPending] = useState<GeneratedPicture | BuiltPicture>();
  /**
   * Which of the two this folder holds is being asked for.
   *
   * A thing by default, because most sprites are one and every project starts
   * with more of them than surfaces.
   */
  const [kind, setKind] = useState<ImageKind>('thing');
  const [busy, setBusy] = useState(false);
  /**
   * A kept picture's answer, held until the host's project has the file.
   *
   * A host writes from the project it last rendered with, and the keep's
   * write has not reached that render when the keep resolves: answering at
   * once let the host's write replace the file the keep had just made.
   */
  const [awaiting, setAwaiting] = useState<PickedSprite>();
  useEffect(() => {
    if (!awaiting) {
      return undefined;
    }
    if (sprites.includes(awaiting.sprite)) {
      onPick(awaiting);
      return undefined;
    }
    // A host that never lists it is still answered.
    const late = window.setTimeout(() => onPick(awaiting), 3000);
    return () => window.clearTimeout(late);
  }, [awaiting, sprites, onPick]);

  /**
   * Write what is drawn, before the confirm does its own job.
   *
   * Answers what landed, or nothing when the write refused — which is the one
   * case a caller must not walk past: the panel has said why by then, and
   * carrying on would lose the picture the learner was looking at.
   */
  const keepDrawn = async (
    picture: GeneratedPicture,
  ): Promise<string | undefined> => {
    setBusy(true);
    const file = await onKeep?.(picture);
    setBusy(false);
    if (!file) {
      return undefined;
    }
    setPending(undefined);
    setDescribing(false);
    setBuilding(false);
    return file;
  };

  /**
   * Use this picture: keep what is drawn and use THAT, or the one already
   * selected when nothing was drawn.
   */
  const use = async () => {
    if (busy) {
      return;
    }
    if (!pending) {
      if (picked) {
        onPick(chose(picked));
      }
      return;
    }
    const file = await keepDrawn(pending);
    if (file) {
      setAwaiting(pickedFrom(file, pending as BuiltPicture));
    }
  };

  /** One of the ways to get another picture, drawn as a tile of the grid. */
  const action = (
    key: string,
    icon: string,
    label: string,
    onClick: () => void,
  ) => (
    <li key={key}>
      <button
        type="button"
        className={`${styles.tile} ${styles.action}`}
        aria-label={label}
        title={label}
        onClick={onClick}
      >
        <FontAwesomeV6Icon iconName={icon} iconStyle="solid" />
        <Typography variant="body4">{label}</Typography>
      </button>
    </li>
  );

  return (
    <Dialog
      role="dialog"
      title={title}
      description={description}
      onClose={onCancel}
      closeLabel="Close"
      primaryButtonProps={{
        children:
          busy || awaiting ? 'Keeping the picture…' : 'Use this picture',
        // A drawn picture is as good an answer as a selected one, and
        // before it is kept it is the only one this dialog has.
        disabled: busy || !!awaiting || (!picked && !pending),
        onClick: () => void use(),
      }}
      secondaryButtonProps={{children: 'Cancel', onClick: onCancel}}
      customContent={
        <div className={styles.body}>
          {building ? (
            <BuildPicture
              kind={buildKind}
              kinds={BUILDABLE}
              onKind={setBuildKind}
              onBuilt={setPending}
              onBack={() => {
                setPending(undefined);
                setBuilding(false);
              }}
              onKeep={onKeep}
              onKept={(file, picture) => {
                setChosen(keyOf(pickedFrom(file, picture)));
                setPending(undefined);
                setBuilding(false);
              }}
            />
          ) : describing ? (
            <DescribePicture
              drawing={drawing}
              kind={kind}
              kinds={DRAWABLE}
              onKind={setKind}
              placeholder={
                kind === 'thing' ? 'a purple crab' : 'mossy stone bricks'
              }
              onDrew={setPending}
              onBack={() => {
                // Back to the palette is a rejection of the drawn one, so the
                // confirm must not then keep it.
                setPending(undefined);
                setDescribing(false);
              }}
              onKeep={onKeep}
              // …and it comes back to the palette selected, where the picture
              // it just became one of is under the cursor the learner left.
              onKept={file => {
                setChosen(file);
                setPending(undefined);
                setDescribing(false);
              }}
            />
          ) : (
            <>
              <ul ref={palette} className={styles.palette} {...listProps}>
                {action('import', 'download', 'Import', onImport)}
                {onNew && action('new', 'plus', 'New', onNew)}
                {onUpload && action('upload', 'upload', 'Upload', onUpload)}
                {drawing &&
                  action('draw', 'wand-magic-sparkles', 'Describe', () =>
                    setDescribing(true),
                  )}
                {action('build', 'puzzle-piece', 'Build', () =>
                  setBuilding(true),
                )}
                {tiles.map(tile => (
                  <li key={tile.key}>
                    <button
                      ref={tile.key === keyOf(current) ? holding : undefined}
                      {...itemProps(tile.key)}
                      type="button"
                      className={
                        tile.key === chosen
                          ? `${styles.tile} ${styles.tileChosen}`
                          : styles.tile
                      }
                      aria-pressed={tile.key === chosen}
                      aria-label={tile.label}
                      title={tile.label}
                      onClick={() => setChosen(tile.key)}
                      onDoubleClick={() => onPick(chose(tile))}
                    >
                      <CellThumb
                        image={tile.image}
                        cell={tile.area}
                        scale={
                          TILE / Math.max(tile.area.width, tile.area.height, 1)
                        }
                      />
                    </button>
                  </li>
                ))}
              </ul>
              {tiles.length === 0 && (
                <Typography variant="body2">
                  This project has no pictures yet.
                </Typography>
              )}
            </>
          )}
        </div>
      }
    />
  );
};
