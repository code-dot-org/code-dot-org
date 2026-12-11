// The Images tab: the project's images down the left, the one being worked
// on large in the middle, and the AI panel at the right with the words to
// make or remake it. A generated or drawn picture is written to the project
// as soon as it is ready; the student does not confirm it.

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {queryParams} from '@cdo/apps/code-studio/utils';
import {ImageSource} from '@cdo/apps/p5lab/spritelab/lab2/ai/images/imageCache';
import {
  GeneratedImageResult,
  UploadImageFunction,
} from '@cdo/apps/p5lab/spritelab/lab2/ai/images/imageGeneration';
import {
  ImageKind,
  imageKindLabel,
  imageKindPhrase,
  ImageSubject,
  ImageType,
} from '@cdo/apps/p5lab/spritelab/lab2/ai/images/types';
import {
  CHARACTER_STRIP_FRAME_COUNT,
  CHARACTER_STRIP_POSES,
  standingFrameIndex,
} from '@cdo/apps/p5lab/spritelab/lab2/characterAnimations';
import {
  onTrimsUpdated,
  trimAnimationListImages,
} from '@cdo/apps/p5lab/spritelab/lab2/imageTrim';
import {BACKGROUND_GROUND_COLOR} from '@cdo/apps/p5lab/spritelab/lab2/paintBlank';
import EditorStrip, {
  EditHistory,
} from '@cdo/apps/p5lab/spritelab/lab2/views/components/EditorStrip';
import {
  FREEPLAY_BRUSH_SIZES,
  FREEPLAY_TOOLBAR,
  FREEPLAY_TOOLS,
  PAINT_BRUSH_SIZES,
  PAINT_COLORS,
  PAINT_START_COLOR,
  PAINT_TOOLBAR,
  PAINT_TOOLS,
} from '@cdo/apps/p5lab/spritelab/lab2/views/sentence/paintTools';
import SentenceScene from '@cdo/apps/p5lab/spritelab/lab2/views/sentence/SentenceScene';
import {Verdict} from '@cdo/apps/p5lab/spritelab/lab2/views/sentence/verdict';
import {readWordLayout} from '@cdo/apps/p5lab/spritelab/lab2/views/sentence/wordLayout';
import PixelEditor from '@cdo/apps/pixelEditor/PixelEditor';
import FlaggedImageModal from '@cdo/apps/sharedComponents/FlaggedImageModal';
import UploadsDisabledModal from '@cdo/apps/sharedComponents/UploadsDisabledModal';
import ImageUploadModal from '@cdo/apps/templates/imageUploadWarning/ImageUploadModal';
import {useAppSelector} from '@cdo/apps/util/reduxHooks';

import AdvancedPopover, {
  AdvancedSettings,
  DEFAULT_ADVANCED,
} from './AdvancedPopover';
import FrameRow from './FrameRow';
import {frameGroups} from './frames';
import ImageFrame from './ImageFrame';
import ImageList, {DraftEntry} from './ImageList';
import {currentPixels} from './imagePixels';
import MakePane from './MakePane';
import OwnWorkPane from './OwnWorkPane';
import PaintPlaceholder from './PaintPlaceholder';
import {listProjectImages, ProjectImage} from './projectImages';
import LearningDialog from './teaching/LearningDialog';
import RatingBar from './teaching/RatingBar';
import ReopenedBehindTheScenes from './teaching/ReopenedBehindTheScenes';
import useLearningStory from './teaching/useLearningStory';
import useDrawing from './useDrawing';
import useImageUpload, {MODERATION_APP_NAME} from './useImageUpload';
import useImageWriter, {ImageTarget, UploadedImage} from './useImageWriter';

import styles from './images-tab.module.scss';

export interface UploadWarningSettings {
  alreadyAgreed: boolean;
  isTeacher: boolean;
  onConfirm: () => void;
}

interface ImagesTabProps {
  uploadImage?: UploadImageFunction;
  /** Drop every reference to a deleted image (called after the removal). */
  onDeleteImage: (name: string) => void;
  /** The one type of image this level offers to generate. */
  lockedImageType?: ImageType;
  lockedImageSubject?: ImageSubject;
  /** Recorded on every image made here. */
  imageRole?: string;
  /** The level's task is a single image (level mode `oneImage`): the tab
      opens on it, or on the empty slot it will fill. */
  oneImage?: boolean;
  /** The level's own image exists: one of its type was made on this visit,
      or one carrying the level's role was made on an earlier visit. Until
      then the plus is offered. After that there is no plus: the student
      can regenerate or edit the existing image, and cannot add a second
      one for the same role. */
  ownImageMade?: boolean;
  /** The level tells how AI made the image (level mode `learning`). */
  learning?: boolean;
  /** The level being visited; a new level is a new visit. */
  levelId?: number;
  /** Generations the student has left on this level; unlimited when
      unset. */
  generationsLeft?: number;
  /** Called when a generation request is sent to the model. */
  onGenerate?: () => void;
  onGenerateFailed?: () => void;
  /** Students may add images, draw on them and delete them. */
  editingOffered?: boolean;
  /** No New button, even where `editingOffered` would show one: the
      student works on the images already listed. */
  noNewImages?: boolean;
  /** No Delete button, even where `editingOffered` would show one. */
  noDeletingImages?: boolean;
  /** The paint tools are the limited set. Without it they are the full
      set free play has. */
  limitedPaintTools?: boolean;
  /** The kinds of image the list shows. Every kind when unset. */
  imageKinds?: ImageType[];
  /** Enable the user to upload their own images. */
  enableImageUpload?: boolean;
  /** Uploads are blocked: the button stays visible but explains why when pressed. */
  uploadsBlocked?: boolean;
  uploadWarningSettings?: UploadWarningSettings;
  /** Any image can be chosen and looked at; nothing can be changed. */
  viewOnly?: boolean;
  /** Width of the right pane in px; it equals the preview column's width
      so the pane sits under that column's header. */
  paneWidth: number;
  onSaveProjectNow?: () => void;
  /** The tab is the one showing; a drawing saves itself when it is not. */
  active?: boolean;
  /** The drawing's undo and redo, for the host's own buttons; null once
      nothing is being drawn. */
  onDrawingHistory?: (history: EditHistory | null) => void;
  /** The advanced settings, for authors. */
  advancedOffered?: boolean;
  /** The level checks that the picture was rated: the rating strip stays
      until a thumb is given. */
  ratingRequired?: boolean;
  /** Where a sentence's picture comes from (imageCache.ts); the cache when
      unset. */
  imageSource?: ImageSource;
  /** Another address to read cached pictures from (QA). */
  imageCacheUrl?: string;
}

const DRAFT_ID = 'draft';

const UPLOAD_ERROR_SHOWN_MS = 10_000;

/** How an image the student drew on is shown. Default: it opens in the
    paint tools with the word menus beside them. `?images-edited=pane`
    shows a pane with Replace image and Edit this image buttons instead;
    `?images-edited=generate` shows the word menus under the image. */
type EditedMode = 'paint' | 'pane' | 'generate';
function readEditedMode(): EditedMode {
  const value = queryParams('images-edited');
  return value === 'pane' || value === 'generate' ? value : 'paint';
}

const ImagesTab: React.FunctionComponent<ImagesTabProps> = ({
  uploadImage,
  onDeleteImage,
  lockedImageType,
  lockedImageSubject,
  imageRole,
  oneImage,
  ownImageMade,
  learning,
  levelId,
  generationsLeft,
  onGenerate,
  onGenerateFailed,
  editingOffered,
  noNewImages,
  noDeletingImages,
  limitedPaintTools,
  imageKinds,
  enableImageUpload,
  uploadsBlocked,
  uploadWarningSettings,
  viewOnly,
  paneWidth,
  onSaveProjectNow,
  active = true,
  onDrawingHistory,
  advancedOffered,
  ratingRequired,
  imageSource,
  imageCacheUrl,
}) => {
  const animationList = useAppSelector(state => state.animationList);
  // The engine trims each image after it loads and stores a thumbnail; the
  // list is rebuilt when one arrives.
  const [trimVersion, setTrimVersion] = useState(0);
  useEffect(() => onTrimsUpdated(() => setTrimVersion(v => v + 1)), []);
  useEffect(() => {
    trimAnimationListImages(animationList);
  }, [animationList]);
  const images = useMemo(
    () =>
      listProjectImages(animationList).filter(
        // The option is edited as JSON, so it may not be a list.
        image =>
          !Array.isArray(imageKinds) || imageKinds.includes(image.imageType)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [animationList, trimVersion, imageKinds]
  );
  const writer = useImageWriter({uploadImage, imageRole, onDeleteImage});
  const editedMode = useMemo(() => readEditedMode(), []);
  const wordLayout = useMemo(() => readWordLayout(), []);
  // Free play paints every image in place, with the word menus beside the
  // tools, so the student can draw on it or make a picture over it.
  const paintsInPlace = editedMode === 'paint' && !!editingOffered && !viewOnly;

  const [advanced, setAdvanced] = useState<AdvancedSettings>(DEFAULT_ADVANCED);
  const [draft, setDraft] = useState<DraftEntry | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  // A session is one image's run of generations and drawings. The sentence
  // scene is remounted, and its state reset, when this number changes.
  const [session, setSession] = useState(0);
  // A scene opened from + takes focus; one opened any other way leaves it.
  const [sceneTakesFocus, setSceneTakesFocus] = useState(false);
  const startSession = useCallback(
    (id: string | null, focus = false) => {
      writer.endSession();
      setChosenId(id);
      setSession(s => s + 1);
      setSceneTakesFocus(focus);
    },
    [writer]
  );
  const startDraft = useCallback(
    (imageType: ImageType, subject?: ImageSubject) => {
      setDraft({id: DRAFT_ID, imageType, subject});
      startSession(DRAFT_ID, true);
    },
    [startSession]
  );

  // The image the level's own task produces: the one tagged with its role,
  // or without a role the newest of its type (the list is newest first, as
  // the dropdowns' role defaults pick it).
  const ownImage =
    imageRole || lockedImageType
      ? images.find(image =>
          imageRole
            ? image.props.role === imageRole
            : image.imageType === lockedImageType
        )
      : undefined;
  // The opening choice is read once at mount; a later change to the list
  // must not move the choice. A level with a role or a type opens on its own
  // image, and a one-image level on the empty slot until that image is made;
  // anything else opens on the project's newest image.
  const openOnRef = useRef(
    lockedImageType || imageRole || oneImage ? ownImage : images[0]
  );
  useEffect(() => {
    setChosenId(openOnRef.current?.key ?? null);
  }, []);

  const chosenImage: ProjectImage | null =
    images.find(image => image.key === chosenId) ?? null;
  const chosenDraft = chosenId === DRAFT_ID ? draft : null;
  // A sprite with no recorded subject (drawn by hand, or edited since it
  // was made) takes the level's subject when it is of the level's image
  // type.
  const sceneKind: ImageKind | null = chosenImage
    ? {
        imageType: chosenImage.imageType,
        subject:
          chosenImage.subject ??
          (chosenImage.imageType === lockedImageType
            ? lockedImageSubject
            : undefined),
      }
    : chosenDraft
    ? {imageType: chosenDraft.imageType, subject: chosenDraft.subject}
    : null;

  // The image a finished picture is written to. A ref, because storePicture
  // is memoized and would otherwise hold the choice from the render that
  // made it.
  const chosenKeyRef = useRef(chosenId);
  chosenKeyRef.current = chosenImage?.key ?? null;
  const saveProjectNowRef = useRef(onSaveProjectNow);
  saveProjectNowRef.current = onSaveProjectNow;
  // `saveNow`: whether the project is saved at once after the picture is
  // stored; false leaves it to the project's throttled save.
  const storePicture = useCallback(
    async (
      target: ImageTarget,
      write: () => Promise<string>,
      saveNow = true,
      stillOpen: () => boolean = () => true
    ) => {
      const key = await write();
      if (!target.key && stillOpen()) {
        // The student may have moved to another image while the upload was
        // in progress; only a draft still chosen becomes the new image's
        // tile. If the student left this new drawing for another new one,
        // both are chosen as DRAFT_ID; `stillOpen` keeps the left one from
        // taking the new one's tile. The choice moves before the draft
        // goes, so no render sees a chosen draft that no longer exists.
        setChosenId(id => (id === DRAFT_ID ? key : id));
        setDraft(null);
      }
      if (saveNow) {
        saveProjectNowRef.current?.();
      }
      return key;
    },
    []
  );
  // The element at the right end of the pane's header bar, where the pane
  // draws its info button.
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  // While a picture is being made the list holds still: choosing another
  // image would unmount the scene and throw the picture away, after it has
  // been counted against the level's limit.
  const [busy, setBusy] = useState(false);
  // Animated is on until the student turns it off, and stays as they left
  // it from image to image; no image or level turns it off for them.
  const [animated, setAnimated] = useState(true);
  const {story, offerStory, handleAsking, tellStory, endStory} =
    useLearningStory({
      active,
      learning,
      levelId,
    });
  const tools = useDrawing({
    images,
    saveEdited: writer.saveEdited,
    storePicture,
    active,
    onDrawingHistory,
    saveProjectNow: () => saveProjectNowRef.current?.(),
  });
  const {drawing, startDrawing, leaveDrawing, stopDrawing, adoptGeneration} =
    tools;
  const {closedPicture, releaseClosedPicture} = tools;
  // The canvas copy kept when Done closed the tools is for one image, so it
  // is dropped when another image is chosen.
  useEffect(() => {
    if (closedPicture && closedPicture.key !== chosenId) {
      releaseClosedPicture();
    }
  }, [chosenId, closedPicture, releaseClosedPicture]);

  const [uploadError, setUploadError] = useState<{text: string} | null>(null);
  const [uploadStatus, setUploadStatus] = useState('');
  useEffect(() => {
    if (!uploadError) {
      return;
    }
    const timer = setTimeout(() => setUploadError(null), UPLOAD_ERROR_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [uploadError]);
  // Save the project at once: the deleted picture's file is removed only
  // after a saved project no longer names it.
  const handleDelete = useCallback(
    (key: string) => {
      writer.deleteImage(key);
      saveProjectNowRef.current?.();
    },
    [writer]
  );
  const handleUploaded = useCallback(
    async (kind: ImageKind, image: UploadedImage) => {
      const target: ImageTarget = {
        key: null,
        imageType: kind.imageType,
        subject: kind.subject,
      };
      const key = await writer.acceptUploaded(target, image);
      leaveDrawing();
      setDraft(null);
      startSession(key);
      saveProjectNowRef.current?.();
      setUploadStatus(`${imageKindLabel(kind.imageType, kind.subject)} added.`);
    },
    [leaveDrawing, startSession, writer]
  );
  const upload = useImageUpload({
    onAccepted: handleUploaded,
    onError: message => setUploadError({text: message}),
    onProgress: setUploadStatus,
  });

  const [pendingUpload, setPendingUpload] = useState<{
    kind: ImageKind;
    trigger: HTMLElement | null;
  } | null>(null);

  const [uploadsBlockedShown, setUploadsBlockedShown] = useState(false);

  const handleUpload = useCallback(
    (kind: ImageKind, trigger: HTMLElement | null) => {
      setUploadError(null);
      if (uploadWarningSettings && !uploadWarningSettings.alreadyAgreed) {
        setPendingUpload({kind, trigger});
        return;
      }
      upload.pickFile(kind, trigger);
    },
    [upload, uploadWarningSettings]
  );

  const cancelPendingUpload = useCallback(() => {
    setPendingUpload(null);
    pendingUpload?.trigger?.focus();
  }, [pendingUpload]);

  const confirmPendingUpload = useCallback(() => {
    if (!pendingUpload) {
      return;
    }
    setPendingUpload(null);
    uploadWarningSettings?.onConfirm();
    upload.pickFile(pendingUpload.kind, pendingUpload.trigger);
  }, [pendingUpload, upload, uploadWarningSettings]);

  const handleKeep = useCallback(
    async (result: GeneratedImageResult) => {
      const target: ImageTarget = {
        key: chosenKeyRef.current,
        imageType: result.generation.imageType,
        subject: result.generation.subject,
      };
      await storePicture(target, () => writer.acceptGenerated(target, result));
    },
    [writer, storePicture]
  );
  // The verdict is written onto the stored picture's generation record.
  // Its pixels are not touched, so anything drawn on the picture since it
  // was generated is kept.
  const handleRate = useCallback(
    async (verdict: Verdict) => {
      const key = chosenKeyRef.current;
      if (!key) {
        return false;
      }
      const generation = writer.rateGenerated(key, verdict);
      if (!generation) {
        // The picture has been edited by hand, which removes its generation
        // record, so there is nowhere to write the verdict. True tells the
        // scene the rating is dealt with, so it does not store its own copy
        // of the picture again, which would go over the student's edits.
        return true;
      }
      adoptGeneration(key, generation);
      await storePicture(
        {key, imageType: generation.imageType},
        async () => key
      );
      return true;
    },
    [writer, storePicture, adoptGeneration]
  );
  // When the chosen image has been deleted, choose the first image left, or
  // none; tools open on it close without saving, since a save would create
  // a new image from the deleted pixels.
  useEffect(() => {
    if (
      chosenId === null ||
      (chosenId === DRAFT_ID && draft) ||
      images.some(image => image.key === chosenId)
    ) {
      return;
    }
    if (drawing?.target.key === chosenId) {
      stopDrawing();
    }
    startSession(images[0]?.key ?? null);
  }, [chosenId, draft, images, startSession, stopDrawing, drawing]);
  const limitedTools = !!limitedPaintTools;
  // An image that is the student's own work (no prompt made its pixels)
  // hides the word menus until Replace image is pressed; the choice is per
  // image, and choosing another image or leaving the tab hides them again.
  const ownWork = !!chosenImage && !chosenImage.props.generation;
  const [wordMenusRequested, setWordMenusRequested] = useState(false);
  useEffect(() => {
    setWordMenusRequested(false);
  }, [chosenId, active]);
  const ownWorkPane = ownWork && !wordMenusRequested && editedMode === 'pane';
  const paintsChosen = !!chosenImage && paintsInPlace;
  // The frame of a character set picked in the row under the frame; the
  // tools open on it, and a pick while they are open is kept for after.
  const [restPick, setRestPick] = useState<{
    key: string;
    index: number;
  } | null>(null);
  const restFrame =
    restPick && restPick.key === chosenImage?.key ? restPick.index : null;
  const restFrameRef = useRef(restFrame);
  restFrameRef.current = restFrame;
  // In free play the paint tools open by themselves, on an existing image
  // and on a new one, so no button is needed to open them.
  const drawOffered = !!sceneKind && !drawing && !paintsInPlace && !viewOnly;
  // The chosen image has been edited by hand since it was generated. The
  // scene still holds the picture as the AI made it, so the frame must show
  // the stored image instead, and the question about the AI's picture no
  // longer applies.
  const editedSinceGenerated = !!chosenImage?.props.edited;
  // The chosen image opens in the paint tools by itself, again on return
  // to the tab, and again once a picture has landed over it.
  const chosenKey = chosenImage?.key;
  const chosenHasSrc = !!chosenImage?.src;
  const kindType = sceneKind?.imageType;
  const kindSubject = sceneKind?.subject;
  const drawingOpen = !!drawing;
  useEffect(() => {
    if (
      paintsChosen &&
      active &&
      !drawingOpen &&
      chosenKey &&
      chosenHasSrc &&
      kindType
    ) {
      startDrawing(
        {key: chosenKey, imageType: kindType, subject: kindSubject},
        restFrameRef.current ?? undefined
      );
    }
  }, [
    paintsChosen,
    active,
    drawingOpen,
    chosenKey,
    chosenHasSrc,
    kindType,
    kindSubject,
    startDrawing,
  ]);
  // In free play a new image, which has no picture yet, opens in the paint
  // tools too, on a blank canvas.
  const draftChosen = !!chosenDraft;
  useEffect(() => {
    if (paintsInPlace && active && !drawingOpen && draftChosen && kindType) {
      startDrawing({key: null, imageType: kindType, subject: kindSubject});
    }
  }, [
    paintsInPlace,
    active,
    drawingOpen,
    draftChosen,
    kindType,
    kindSubject,
    startDrawing,
  ]);
  // A generated picture replacing the image (or blank) being drawn on
  // becomes the image's pixels; the tools close without saving the drawn
  // pixels over it.
  const landedOverPainting =
    !!drawing &&
    !!chosenImage?.props.generation &&
    chosenImage.props.generation !== tools.openedOnGeneration &&
    (drawing.target.key === chosenImage.key || drawing.target.key === null);
  const {abandonDrawing} = tools;
  useEffect(() => {
    if (landedOverPainting) {
      abandonDrawing();
    }
  }, [landedOverPainting, abandonDrawing]);

  // While the tools are open on the chosen set, its frames come from their
  // copy of the frames image, which holds the unsaved frames. The tools can
  // still be open on the image chosen before, for the moment the switch
  // takes.
  const drawingSheet =
    drawing && chosenImage && drawing.target.key === chosenImage.key
      ? drawing.sheet
      : undefined;
  const sheet = drawingSheet ?? chosenImage?.sheet;
  const sheetCount = drawingSheet?.count ?? CHARACTER_STRIP_FRAME_COUNT;
  const shownFrame =
    drawingSheet?.index ??
    restFrame ??
    standingFrameIndex(sheet?.poses ?? CHARACTER_STRIP_POSES);
  const shownPose =
    sheet &&
    frameGroups(sheet.poses, sheetCount).find(group =>
      group.frames.includes(shownFrame)
    )?.key;

  const deleteOffered = !!editingOffered && !noDeletingImages && !viewOnly;
  // The plus menu enables only the level's kind; without one every kind is
  // enabled.
  const lockedKind: ImageKind | undefined = lockedImageType
    ? {
        imageType: lockedImageType,
        subject: lockedImageType === 'sprite' ? lockedImageSubject : undefined,
      }
    : undefined;
  // Where a single image is the task, the plus is shown until that image is
  // made on this visit, and the choice stays on it or on the slot it will
  // take; the project's other tiles are listed but disabled.
  const newOffered =
    !viewOnly && !noNewImages && (!!editingOffered || !ownImageMade);
  const chooseOffered = !!editingOffered;
  const uploadOffered = !!enableImageUpload && newOffered;

  return (
    <div className={styles.tab}>
      {!viewOnly && (
        <div className={styles.panelHeader} style={{width: paneWidth}}>
          <EditorStrip title="AI Prompt" endSlotRef={setHeaderSlot} />
        </div>
      )}
      <ImageList
        disabled={busy || upload.uploading}
        images={images}
        playing={
          sheet && chosenImage && shownPose
            ? {key: chosenImage.key, sheet, only: shownPose}
            : undefined
        }
        draft={draft}
        chosenId={chosenId}
        onChoose={id => {
          if (id === chosenId) {
            return;
          }
          // Where the tools open by themselves, open them with the image,
          // so no frame shows it without them.
          const next = images.find(image => image.key === id);
          const drawsNext = !!next?.src && paintsInPlace;
          if (drawing) {
            leaveDrawing(drawsNext);
          }
          // Choosing an existing image discards the draft; a draft has no
          // picture yet.
          if (id !== DRAFT_ID) {
            setDraft(null);
          }
          startSession(id);
          if (next && drawsNext) {
            startDrawing({
              key: id,
              imageType: next.imageType,
              subject:
                next.subject ??
                (next.imageType === lockedImageType
                  ? lockedImageSubject
                  : undefined),
            });
          }
        }}
        onNew={
          newOffered
            ? kind => {
                if (drawing) {
                  leaveDrawing();
                }
                startDraft(kind.imageType, kind.subject);
              }
            : undefined
        }
        chooseOffered={chooseOffered}
        heading={viewOnly ? 'Images' : undefined}
        newKind={lockedKind}
        onUpload={uploadOffered && !uploadsBlocked ? handleUpload : undefined}
        onUploadBlocked={
          uploadOffered && uploadsBlocked
            ? () => setUploadsBlockedShown(true)
            : undefined
        }
        notice={uploadError?.text}
        onNoticeClose={() => setUploadError(null)}
        onDelete={deleteOffered ? handleDelete : undefined}
      />
      {sceneKind ? (
        <SentenceScene
          key={session}
          imageType={sceneKind.imageType}
          imageSubject={sceneKind.subject}
          initialChoices={
            chosenImage?.props.generation?.choices && {
              sentenceId: chosenImage.props.generation.sentenceId,
              choices: chosenImage.props.generation.choices,
            }
          }
          initialAnimated={animated}
          onAnimatedChange={setAnimated}
          ratingRequired={ratingRequired}
          generationsLeft={generationsLeft}
          onGenerateStart={onGenerate}
          onGenerateFailed={onGenerateFailed}
          onBusyChange={setBusy}
          onKeep={handleKeep}
          onReady={offerStory}
          onRate={handleRate}
          wordLayout={wordLayout}
          compactBehindTheScenes
          focusOnOpen={sceneTakesFocus}
          onTellStory={tellStory}
          imageSource={imageSource}
          imageCacheUrl={imageCacheUrl}
          advanced={
            advancedOffered
              ? {
                  prompt: advanced.prompt,
                  pixelScale: advanced.pixelScale,
                  startFrom:
                    advanced.startFrom && chosenImage
                      ? () => currentPixels(chosenImage.props)
                      : undefined,
                }
              : undefined
          }
          method="tab"
          replacesGenerated={!!chosenImage?.props.generation}
          stillFrame={shownFrame}
          layout={parts => {
            const generating = parts.mode === 'generating';
            const frameRow = sheet && (
              <FrameRow
                sheetSrc={sheet.src}
                frameSize={sheet.frameSize}
                poses={sheet.poses}
                count={sheetCount}
                selected={shownFrame}
                onSelect={index => {
                  if (chosenImage) {
                    setRestPick({key: chosenImage.key, index});
                  }
                  if (drawingSheet) {
                    tools.selectFrame(index);
                  }
                }}
                disabled={!drawingSheet && parts.busy}
              />
            );
            // The scene's own copy of the picture is out of date once the
            // student has drawn on the stored image. While the scene is
            // busy storing a new picture, the stored image's "edited" mark
            // is still the old picture's, so it is ignored until then.
            const sceneCopyStale = editedSinceGenerated && !parts.busy;
            // On a level that requires a rating, the student answers the
            // question about the AI's picture before drawing on it.
            const ratingAwaited =
              parts.rating.offered &&
              parts.rating.required &&
              !parts.rating.verdict &&
              !sceneCopyStale;
            const frame = (
              live?: React.ReactNode,
              above?: React.ReactNode,
              under: React.ReactNode = frameRow
            ) => (
              <ImageFrame
                image={chosenImage}
                frame={shownFrame}
                workspaceClassName={live ? styles.paintFrame : undefined}
                above={above}
                reserveAbove={!viewOnly}
                cover={
                  !live &&
                  !generating &&
                  closedPicture?.key === chosenImage?.key
                    ? closedPicture?.canvas
                    : undefined
                }
                onCoverDone={releaseClosedPicture}
                live={
                  generating
                    ? parts.frame
                    : live ??
                      (parts.frameFilled && !sceneCopyStale
                        ? parts.frame
                        : undefined)
                }
                generating={generating}
                tip={generating ? parts.tip : undefined}
                under={generating ? undefined : under}
                overlay={
                  <>
                    {parts.rating.offered && !sceneCopyStale && (
                      <RatingBar
                        groupRef={parts.rating.ref}
                        verdict={parts.rating.verdict}
                        onJudge={parts.rating.judge}
                        onReasons={parts.rating.explain}
                        onAsking={handleAsking}
                        onDismiss={
                          parts.rating.required
                            ? undefined
                            : parts.rating.dismiss
                        }
                        disabled={parts.busy}
                      />
                    )}
                  </>
                }
              />
            );
            // The pane's second button opens the paint tools. While the
            // tools are open on a level before free play, the same button
            // closes them and keeps the drawing. `doneDisabled` is true for
            // a new drawing that has no strokes yet: there is nothing to
            // keep, so the button cannot be pressed.
            const makePane = (doneDisabled = false, drawnOn = false) => (
              <MakePane
                parts={parts}
                width={paneWidth}
                regenerate={!!chosenImage?.props.generation}
                headerSlot={headerSlot}
                // `drawnOn` covers strokes the open tools hold that are not
                // saved yet: the stored image is marked as edited only
                // once a save has gone through.
                editedByHand={sceneCopyStale || drawnOn}
                onDraw={
                  drawOffered
                    ? () => {
                        setWordMenusRequested(false);
                        startDrawing(
                          {
                            key: chosenImage?.key ?? null,
                            imageType: parts.draft.imageType,
                            subject: parts.draft.subject,
                          },
                          restFrame ?? undefined
                        );
                      }
                    : drawing && !paintsInPlace
                    ? tools.finishDrawing
                    : undefined
                }
                drawLabel={
                  drawing
                    ? drawing.target.key
                      ? 'Done editing'
                      : 'Done drawing'
                    : chosenImage
                    ? 'Edit this image'
                    : 'Draw my own'
                }
                drawIcon={drawing ? 'check' : undefined}
                drawDisabled={drawing ? doneDisabled : ratingAwaited}
                extra={
                  <>
                    {/* The Behind the scenes button sits in this header:
                        the scene's for a picture made this session, one
                        rebuilt from the stored generation record for a
                        reopened image. */}
                    {!parts.behindTheScenes && chosenImage && (
                      <ReopenedBehindTheScenes
                        image={chosenImage}
                        disabled={busy}
                        onTellStory={tellStory}
                      />
                    )}
                    {advancedOffered && (
                      <AdvancedPopover
                        imageType={parts.draft.imageType}
                        settings={advanced}
                        onChange={setAdvanced}
                        hasImage={!!chosenImage}
                        disabled={parts.busy}
                      />
                    )}
                  </>
                }
              />
            );
            if (drawing) {
              return (
                <PixelEditor
                  imageUrl={drawing.imageUrl}
                  onReady={tools.releasePlaceholder}
                  knownPixelGrid={drawing.pixelGridSize}
                  initialRecentColors={drawing.recentColors}
                  opaqueGround={
                    drawing.target.imageType === 'background'
                      ? BACKGROUND_GROUND_COLOR
                      : undefined
                  }
                  tools={limitedTools ? PAINT_TOOLS : FREEPLAY_TOOLS}
                  palette={limitedTools ? PAINT_COLORS : undefined}
                  startColor={limitedTools ? PAINT_START_COLOR : undefined}
                  brushSizes={
                    limitedTools ? PAINT_BRUSH_SIZES : FREEPLAY_BRUSH_SIZES
                  }
                  toolbarGroups={
                    limitedTools ? PAINT_TOOLBAR : FREEPLAY_TOOLBAR
                  }
                  fit="container"
                  toolbarLayout="row"
                  hostUndoRedo
                  onHistoryChange={onDrawingHistory}
                  canvasClassName={styles.paintCanvas}
                  onEdit={tools.scheduleStrokeSave}
                  onSave={tools.handleSave}
                >
                  {editor => {
                    tools.attachEditor(editor);
                    return (
                      <>
                        {frame(
                          <div className={styles.paintStack}>
                            {editor.canvas}
                            {!editor.ready && (
                              <PaintPlaceholder
                                picture={tools.placeholderPicture}
                                src={drawing.imageUrl}
                                pixelated={!!drawing.pixelGridSize}
                              />
                            )}
                          </div>,
                          // The tools stay mounted with their drawing while
                          // a picture is made over it, out of sight.
                          generating ? undefined : (
                            <>
                              {editor.toolbar}
                              {tools.saveFailed && (
                                <p role="alert" className={styles.saveNotice}>
                                  Your drawing could not be saved. It will be
                                  tried again.
                                </p>
                              )}
                            </>
                          ),
                          frameRow
                        )}
                        {makePane(
                          !drawing.target.key && !editor.edited,
                          editor.edited
                        )}
                      </>
                    );
                  }}
                </PixelEditor>
              );
            }
            return (
              <>
                {frame()}
                {viewOnly ? null : ownWorkPane && chosenImage ? (
                  <OwnWorkPane
                    width={paneWidth}
                    edited={!!chosenImage.props.edited}
                    disabled={parts.busy}
                    onGenerate={() => setWordMenusRequested(true)}
                    onDraw={
                      drawOffered
                        ? () =>
                            startDrawing(
                              {
                                key: chosenImage.key,
                                imageType: parts.draft.imageType,
                                subject: parts.draft.subject,
                              },
                              restFrame ?? undefined
                            )
                        : undefined
                    }
                  />
                ) : (
                  makePane()
                )}
              </>
            );
          }}
        />
      ) : (
        <>
          <ImageFrame image={null} reserveAbove={!viewOnly} />
          {!viewOnly && (
            <section
              className={styles.pane}
              style={{width: paneWidth}}
              aria-label="Make your picture"
            >
              <p className={styles.headline}>
                {newOffered
                  ? `Press + to make ${
                      lockedKind
                        ? imageKindPhrase(
                            lockedKind.imageType,
                            lockedKind.subject
                          )
                        : 'an image'
                    }.`
                  : 'This level has no images to make.'}
              </p>
            </section>
          )}
        </>
      )}
      {story && (
        <LearningDialog
          // A new story opens on its first panel.
          key={story.picture.src}
          picture={story.picture}
          prompt={story.prompt}
          imageType={story.imageType}
          onDone={endStory}
          onClose={story.asked ? endStory : undefined}
        />
      )}
      {pendingUpload && (
        <ImageUploadModal
          isOpen
          isTeacher={!!uploadWarningSettings?.isTeacher}
          cancelUpload={cancelPendingUpload}
          confirmUploadWarning={confirmPendingUpload}
          hasVersionHistory={false}
        />
      )}
      {uploadsBlockedShown && (
        <UploadsDisabledModal onClose={() => setUploadsBlockedShown(false)} />
      )}
      <upload.FileInput />
      {upload.flaggedImage && (
        <FlaggedImageModal
          appName={MODERATION_APP_NAME}
          onAccept={upload.acceptFlaggedImage}
          onCancel={upload.cancelFlaggedImage}
        />
      )}
      <p aria-live="polite" className={styles.srOnly}>
        {uploadStatus}
      </p>
    </div>
  );
};

export default ImagesTab;
