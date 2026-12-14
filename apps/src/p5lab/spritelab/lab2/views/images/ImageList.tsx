// The tab's left column: every image of the project as a tile, the one
// being worked on marked, plus the button that adds an image and the button
// that deletes the chosen one.

import Alert from '@code-dot-org/component-library/alert';
import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';
import Modal from '@code-dot-org/component-library/modal';
import {
  Button as MuiButton,
  IconButton as MuiIconButton,
  Typography as MuiTypography,
} from '@mui/material';
import classNames from 'classnames';
import React, {useEffect, useId, useRef, useState} from 'react';

import {
  imageKindNoun,
  ImageSubject,
  ImageType,
} from '@cdo/apps/p5lab/spritelab/lab2/ai/images/types';
import {PoseKey} from '@cdo/apps/p5lab/spritelab/lab2/characterAnimations';
import AnimatedSheetPreview from '@cdo/apps/p5lab/spritelab/lab2/views/AnimatedSheetPreview';
import StripFrame from '@cdo/apps/p5lab/spritelab/lab2/views/StripFrame';

import ImageKindMenu, {NewImageKind} from './ImageKindMenu';
import {ProjectImage, imageSpokenName} from './projectImages';

import styles from './images-tab.module.scss';

// Space kept above or below a slot scrolled into view, so its chosen ring,
// drawn outside the tile, is not clipped.
const SLOT_SCROLL_MARGIN = 8;

/** The list's kinds, in the order they are listed: the plus menu's order. */
type KindId = 'character' | 'object' | 'background' | 'block';
const KINDS: {id: KindId; title: string}[] = [
  {id: 'character', title: 'Characters'},
  {id: 'background', title: 'Backgrounds'},
  {id: 'object', title: 'Objects'},
  {id: 'block', title: 'Blocks'},
];
const kindOf = (imageType: ImageType, subject?: ImageSubject): KindId =>
  imageType === 'sprite'
    ? subject === 'object'
      ? 'object'
      : 'character'
    : imageType;

/** An image not made yet: its tile holds the place the finished image's
    tile will take. */
export interface DraftEntry {
  id: string;
  imageType: ImageType;
  subject?: ImageSubject;
}

interface ImageListProps {
  images: ProjectImage[];
  draft: DraftEntry | null;
  /** The chosen image's key, or the draft's id. */
  chosenId: string | null;
  onChoose: (id: string) => void;
  /** Whether the choice may move to another image. A level about one image
      keeps it where it is: the other tiles are listed but disabled. */
  chooseOffered?: boolean;
  heading?: string;
  /** Called with the kind picked from the plus menu; absent when the level
      does not let students add images, and the plus is then hidden. */
  onNew?: (kind: NewImageKind) => void;
  /** The one kind the level lets students make; the menu disables every
      other kind. */
  newKind?: NewImageKind;
  onUpload?: (kind: NewImageKind, trigger: HTMLElement | null) => void;
  onUploadBlocked?: () => void;
  /** Why the last upload was refused. */
  notice?: string;
  onNoticeClose?: () => void;
  /** Delete the chosen image; absent where images cannot be deleted. */
  onDelete?: (key: string) => void;
  /** Hold the list still, while a picture is being made: choosing another
      image then would throw the picture away. */
  disabled?: boolean;
  /** The chosen character set's tile plays one of its poses, from its
      frames image as it is now (the tools' copy while they are open). */
  playing?: {
    key: string;
    sheet: NonNullable<ProjectImage['sheet']>;
    only: PoseKey;
  };
}

const ImageList: React.FunctionComponent<ImageListProps> = ({
  images,
  draft,
  chosenId,
  onChoose,
  chooseOffered = true,
  heading = 'Images',
  onNew,
  newKind,
  onUpload,
  onUploadBlocked,
  notice,
  onNoticeClose,
  onDelete,
  disabled,
  playing,
}) => {
  // The delete confirmation is open; changing the chosen image closes it.
  const [confirming, setConfirming] = useState(false);
  // The kinds menu is open while it has its button to hang from.
  const [menuButton, setMenuButton] = useState<HTMLElement | null>(null);
  const menuId = useId();
  const [uploadMenuButton, setUploadMenuButton] = useState<HTMLElement | null>(
    null
  );
  const uploadMenuId = useId();
  useEffect(() => setConfirming(false), [chosenId]);
  // Scroll the tiles box so a new draft slot is fully visible, smoothly
  // unless the student asked for less motion. It runs one animation frame
  // after the draft mounts: a scroll in the same frame as the layout change
  // was undone by the layout. It keys on the draft object, which is new for
  // every draft although every draft has the same id, so each new slot
  // scrolls.
  const tilesRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!draft) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const tiles = tilesRef.current;
      const slot = draftRef.current;
      // clientHeight is 0 before layout.
      if (!tiles || !slot || !tiles.clientHeight) {
        return;
      }
      const box = tiles.getBoundingClientRect();
      const rect = slot.getBoundingClientRect();
      const top = tiles.scrollTop + rect.top - box.top - SLOT_SCROLL_MARGIN;
      const bottom =
        tiles.scrollTop + rect.bottom - box.top + SLOT_SCROLL_MARGIN;
      const target =
        top < tiles.scrollTop
          ? top
          : bottom > tiles.scrollTop + tiles.clientHeight
          ? bottom - tiles.clientHeight
          : null;
      if (target === null) {
        return;
      }
      const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      tiles.scrollTo({top: target, behavior: reduced ? 'auto' : 'smooth'});
    });
    return () => window.cancelAnimationFrame(frame);
  }, [draft]);
  const chosenImage = images.find(image => image.key === chosenId);
  const deletable = !!onDelete && !!chosenImage;
  const uploadMenuOffered = !!onUpload && !onUploadBlocked && !newKind;
  return (
    <section className={styles.list} aria-label={heading}>
      <div className={styles.listHeader}>
        <div className={styles.listTitle}>
          <MuiTypography
            component="h3"
            variant="h6"
            className={styles.listName}
          >
            {heading}
          </MuiTypography>
          <MuiTypography
            component="p"
            variant="body3"
            className={styles.listCount}
          >
            {images.length} {images.length === 1 ? 'image' : 'images'}
          </MuiTypography>
        </div>
        {onNew && (
          <>
            <MuiButton
              variant="contained"
              color="primary"
              className={styles.newButton}
              aria-label="New image"
              disabled={disabled}
              aria-haspopup="menu"
              aria-expanded={!!menuButton}
              aria-controls={menuButton ? menuId : undefined}
              onClick={event => setMenuButton(event.currentTarget)}
            >
              <FontAwesomeV6Icon iconName="plus" aria-hidden />
            </MuiButton>
            <ImageKindMenu
              id={menuId}
              anchorEl={menuButton}
              onClose={() => setMenuButton(null)}
              onPick={onNew}
              onlyKind={newKind}
            />
          </>
        )}
        {(onUpload || onUploadBlocked) && (
          <>
            <MuiButton
              variant="outlined"
              color="primary"
              className={styles.newButton}
              aria-label="Upload image"
              disabled={disabled}
              aria-haspopup={
                uploadMenuOffered
                  ? 'menu'
                  : onUploadBlocked
                  ? 'dialog'
                  : undefined
              }
              aria-expanded={uploadMenuOffered ? !!uploadMenuButton : undefined}
              aria-controls={uploadMenuButton ? uploadMenuId : undefined}
              onClick={event => {
                if (onUploadBlocked) {
                  onUploadBlocked();
                } else if (newKind) {
                  onUpload?.(newKind, event.currentTarget);
                } else {
                  setUploadMenuButton(event.currentTarget);
                }
              }}
            >
              <FontAwesomeV6Icon iconName="arrow-up-from-bracket" aria-hidden />
            </MuiButton>
            {uploadMenuOffered && (
              <ImageKindMenu
                id={uploadMenuId}
                anchorEl={uploadMenuButton}
                onClose={() => setUploadMenuButton(null)}
                onPick={kind => onUpload?.(kind, uploadMenuButton)}
                action="Upload"
              />
            )}
          </>
        )}
      </div>
      <div ref={tilesRef} className={styles.tiles}>
        {KINDS.map(kind => {
          const kindImages = images.filter(
            image => kindOf(image.imageType, image.subject) === kind.id
          );
          const kindDraft =
            draft && kindOf(draft.imageType, draft.subject) === kind.id
              ? draft
              : null;
          if (!kindImages.length && !kindDraft) {
            return null;
          }
          return (
            <React.Fragment key={kind.id}>
              <MuiTypography
                component="h4"
                variant="overline2"
                className={styles.tilesHeader}
              >
                {kind.title}
              </MuiTypography>
              {/* The draft tile goes first because the project puts a new
                  image at the front of the list. */}
              {kindDraft && (
                <div
                  ref={draftRef}
                  className={classNames(
                    styles.tileSlot,
                    kindDraft.id === chosenId && styles.tileSlotChosen
                  )}
                >
                  <button
                    type="button"
                    className={classNames(styles.tile, styles.tileDraft)}
                    aria-pressed={kindDraft.id === chosenId}
                    disabled={disabled}
                    aria-label={`New ${imageKindNoun(
                      kindDraft.imageType,
                      kindDraft.subject
                    )}`}
                    onClick={() => onChoose(kindDraft.id)}
                  />
                </div>
              )}
              {kindImages.map(image => {
                const chosen = image.key === chosenId;
                const choiceLocked = !chooseOffered && !chosen;
                return (
                  <div
                    key={image.key}
                    className={classNames(
                      styles.tileSlot,
                      chosen && styles.tileSlotChosen
                    )}
                  >
                    <button
                      type="button"
                      className={styles.tile}
                      aria-pressed={chosen}
                      aria-label={imageSpokenName(image.props)}
                      disabled={disabled || choiceLocked}
                      onClick={() => onChoose(image.key)}
                    >
                      {playing?.key === image.key ? (
                        <AnimatedSheetPreview
                          {...playing.sheet}
                          only={playing.only}
                        />
                      ) : image.tileFrame ? (
                        <StripFrame
                          sheetSrc={image.tileFrame.src}
                          frameSize={image.tileFrame.frameSize}
                          index={image.tileFrame.index}
                        />
                      ) : (
                        image.thumb && (
                          <img
                            src={image.thumb}
                            alt=""
                            className={classNames(
                              image.pixelated && styles.pixelArt
                            )}
                          />
                        )
                      )}
                    </button>
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
      {notice && (
        <Alert
          text={notice}
          type="danger"
          size="xs"
          className={styles.listNotice}
          onClose={onNoticeClose}
          closeLabel="Dismiss"
        />
      )}
      {deletable && (
        <div className={styles.listFooter}>
          <MuiIconButton
            variant="contained"
            color="error"
            size="small"
            className={styles.deleteButton}
            aria-label="Delete image"
            disabled={disabled}
            onClick={() => setConfirming(true)}
          >
            <FontAwesomeV6Icon iconName="trash-can" aria-hidden />
          </MuiIconButton>
        </div>
      )}
      {confirming && chosenImage && (
        <Modal
          title="Delete this image?"
          className={styles.deleteDialog}
          customContent={
            <div className={styles.deleteLead}>
              {chosenImage.thumb && (
                <img
                  src={chosenImage.thumb}
                  alt={imageSpokenName(chosenImage.props)}
                  className={classNames(
                    styles.deleteThumb,
                    chosenImage.pixelated && styles.pixelArt
                  )}
                />
              )}
              <MuiTypography
                variant="body2"
                component="p"
                id="dsco-dialog-description"
                className={styles.deleteText}
              >
                It goes from your project, and from any scene using it.
              </MuiTypography>
            </div>
          }
          onClose={() => setConfirming(false)}
          secondaryButtonProps={{
            children: 'Cancel',
            onClick: () => setConfirming(false),
          }}
          primaryButtonProps={{
            children: 'Delete',
            color: 'error',
            onClick: () => {
              setConfirming(false);
              onDelete?.(chosenImage.key);
            },
          }}
        />
      )}
    </section>
  );
};

export default ImageList;
