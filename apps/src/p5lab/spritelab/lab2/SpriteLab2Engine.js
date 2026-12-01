import * as BlocklyCore from 'blockly/core';

import BlocklyModeErrorHandler from '@cdo/apps/BlocklyModeErrorHandler';
import {injectErrorHandler} from '@cdo/apps/lib/util/javascriptMode';
import {APP_HEIGHT, APP_WIDTH} from '@cdo/apps/p5lab/constants';
import {
  isLoadFromSourceSettled,
  setRetainBlobsOnLoad,
  setStoreLoadedImagesAsObjectUrls,
} from '@cdo/apps/p5lab/redux/animationList';
import {getStore} from '@cdo/apps/redux';
import HttpClient from '@cdo/apps/util/HttpClient';

import SpriteLab from '../SpriteLab';

import {
  askAiChoice,
  askAiErrorMessage,
  askAiRefusal,
  askAiText,
  AskAiError,
} from './ai/text/askAi';
import {SPRITELAB2_HELPER_CODE} from './blockly/blockDefinitions';
import {burstBoxes} from './bursts';
import {
  isMoving,
  jumpFrame,
  nextFacing,
  pickPose,
  poseFrame,
  poseStartTick,
  posesByImageName,
  teeterTicks,
} from './characterAnimations';
import {createEngineFeatures} from './engineFeatures';
import {
  animationNames,
  filterAnimationsToNames,
  loadedAnimations,
  trimAnimationListImages,
} from './imageTrim';
import {ParticleLayer} from './particles';
import {
  askAiAnswered,
  askAiFailed,
  askAiPending,
  clearAskAi,
  clearPrompt,
  showPrompt,
} from './redux/spriteLab2Redux';
import {
  asSoundEffect,
  playPreset,
  playSoundEffect,
  stopSoundEffects,
  synthPresetOf,
} from './soundEffects';
import {drawSpeechBubble} from './speechBubble';

// What a say bubble lasts (actionCommands spriteSay), so a title and a say
// started together go together.
const TITLE_SECONDS = 4;
const TITLE_TEXT_PX = 48;
const TITLE_STROKE_PX = 6;
const TITLE_MARGIN_PX = 16;

const NOOP = () => {};

// How long a run waits for the project's images before going ahead without
// the stragglers.
const IMAGE_LOAD_GRACE_MS = 10000;

// The three positions of the story position block. Sized so a left and a
// right character fit in one scene; y puts their feet near the ground line.
const STORY_LANE_X = {left: 100, center: 200, right: 300};
const STORY_LANE_Y = 270;
const STORY_LANE_SPRITE_SIZE = 210;

// Extra canvas density beyond the device pixel ratio: the canvas is 400
// logical px and the Playspace transform-scales it to ~900 CSS px on the
// Play tab, so stock density paints ~2x2 blocks per canvas pixel.
// Coordinates stay 400-based.
const CANVAS_DENSITY_FACTOR = 2;

// How long a restart quiets further restarts: long enough to see the scene
// run again before another collision can end it.
const RESTART_QUIET_MS = 1000;
/**
 * Stand-in for the StudioApp singleton: exactly the members the classic
 * engine touches (see P5Lab execute()/initInterpreter()). getCode is the
 * program-injection seam; hideSource/editCode/editor keep the interpreter off
 * the nonexistent droplet/ace editor; the hasUnwanted... and clearAndAttach...
 * stubs let the inherited execute() run unchanged.
 */
function makeStudioAppStub(engine) {
  return {
    libraries: {},
    getCode: () => engine.userCode || '',
    isUsingBlockly: () => true,
    // Force the interpreter down its no-editor code path (we have no ace/droplet
    // editor to highlight).
    hideSource: true,
    editCode: false,
    editor: undefined,
    share: false,
    hasContainedLevels: false,
    clearAndAttachRuntimeAnnotations: NOOP,
    hasUnwantedExtraTopBlocks: () => false,
    hasDuplicateVariablesInForLoops: () => false,
    displayWorkspaceAlert: NOOP,
    closeAlert: NOOP,
    setCheckForEmptyBlocks: NOOP,
    toggleRunReset: NOOP,
    onResize: NOOP,
  };
}

// The engine's reset path calls into mobileControls; there's no dpad DOM here.
const NOOP_MOBILE_CONTROLS = {init: NOOP, update: NOOP, reset: NOOP};

/**
 * Adapts the classic Sprite Lab p5.play engine for use inside a Lab2 React view.
 * Owns no Blockly workspace and no StudioApp; the caller compiles the workspace
 * to JS and feeds it via run(code).
 */

export default class SpriteLab2Engine extends SpriteLab {
  constructor(defaultAnimations) {
    super(defaultAnimations);
    // Loaded images live as object URLs, not heap-resident base64 strings
    // (legacy labs keep dataURIs for Piskel).
    setStoreLoadedImagesAsObjectUrls(true);
    // This lab saves images through its own asset uploads, so loaded
    // animations don't keep their Blobs (legacy needs them for
    // cloneAnimation).
    setRetainBlobsOnLoad(false);
    // captureFirstFrame() callbacks, called with the canvas as the first
    // frame of the next run is drawn (see onP5Setup and captureFrameIfDue).
    this.frameCaptureWaiters_ = [];
    this.frameCaptureArmed_ = false;
    // A preview run draws its first frame and holds there: the clock and
    // the loop stop, so the frame shows what the program sets up and no
    // event fires until Play.
    this.holdFirstFrame_ = false;
    this.held_ = false;
    this.firstFrameDue_ = false;
    this.isBlockly = true;
    this.studioApp_ = makeStudioAppStub(this);
    this.mobileControls = NOOP_MOBILE_CONTROLS;
    this.showMobileControls = NOOP;
    this.debuggerEnabled = false;
    this.userCode = '';
    // Image names the current program's compile registered
    // (imageReferences.ts): the preload's scope. Null — a program set
    // without a collected compile — preloads everything rather than guess.
    this.referencedImages = null;
    // Scene-jump handlers, set by the view (it compiles the target and
    // re-runs).
    this.onGoToScene = null;
    this.onRestartScene = null;
    this.onPlayMusic = null;
    // (text) when a sprite starts saying or thinking something new.
    this.onSpeech = null;
    // ({touching: image names, height: 0 floor to 1 top}) each frame a
    // player exists.
    this.onPlayerProgress = null;
    // Which on-screen controls fit the running scene: fires on every run
    // and on each set-gravity block, with {platformer, gravity}.
    this.onControlsChange = null;
    // When the last restart fired, for the quiet window above.
    this.lastRestartAt_ = 0;
    // Jump lifecycle for the view's cover/fade: start fires with the block,
    // land when the target scene runs, cancel on abort.
    this.onSceneJumpStart = null;
    this.onSceneJumpLand = null;
    this.onSceneJumpCancel = null;
    // Decoded images, reused by name across re-runs; handed to each p5
    // wrapper as its cache.
    this.preloads_ = {};
    // Guards against overlapping execute() calls (see runProgram/onP5Setup).
    this.executeInFlight_ = false;
    this.executeStartedAt_ = 0;
    // Set by destroy(): a rerun queued before the view left this engine
    // behind must not start a program in it.
    this.destroyed_ = false;
    this.rerunAfterExecute_ = false;
    this.runId_ = 0;
    this.aiSetters_ = new Map();
    this.aiPending_ = new Set();
    // True from a jump trigger until the target runs; repeat triggers are
    // ignored meanwhile.
    this.sceneJumpInFlight_ = false;
    // Settles a pending image-grace wait (see
    // whenAnimationsAreReadyOrGivenUp_).
    this.imageWaitCancel_ = null;
    // Unsubscribes the watch that re-runs once the images still loading at
    // a give-up have settled (see onImageLoadGiveUp_).
    this.lateImagesUnsubscribe_ = null;
    // True while nobody can see the playspace (see setDrawPaused).
    this.drawPaused_ = false;
    // The weather and the bursts in flight, drawn inside the paint.
    this.particles_ = new ParticleLayer();
    // The show-title block's text and when it goes, in unpaused seconds.
    this.title_ = null;
    this.features_ = createEngineFeatures(this);
  }

  // Calls a hook on every feature that has it (see engineFeatures.js).
  eachFeature_(hook, ...args) {
    this.features_.forEach(feature => feature[hook]?.(...args));
  }

  // The first answer a feature gives to a question, or undefined when none
  // has one.
  askFeatures_(hook, ...args) {
    for (const feature of this.features_) {
      const answer = feature[hook]?.(...args);
      if (answer !== undefined) {
        return answer;
      }
    }
    return undefined;
  }

  /** The audio's observer of the player, or null. */
  setPlayerObserver(observer) {
    this.eachFeature_('setPlayerObserver', observer);
  }

  /** On the first frame of a run, when captureFirstFrame callbacks are
      waiting: paints with `draw`, if given, then hands them the canvas. */
  captureFrameIfDue(draw) {
    if (!this.frameCaptureArmed_) {
      return;
    }
    this.frameCaptureArmed_ = false;
    draw?.();
    this.settleFrameCaptures_(this.p5Wrapper.p5.canvas);
  }

  /** The title across the middle of the view, over everything, until its
      time is up; not on the preview frame, as speech bubbles are not. */
  drawTitle_(library) {
    const title = this.title_;
    if (!title || library.isPreviewFrame()) {
      return;
    }
    if (library.getUnpausedWorldTime() >= title.until) {
      this.title_ = null;
      return;
    }
    const p5 = library.p5;
    p5.push();
    p5.textAlign(p5.CENTER, p5.CENTER);
    p5.textStyle(p5.BOLD);
    p5.textSize(TITLE_TEXT_PX);
    p5.stroke('white');
    p5.strokeWeight(TITLE_STROKE_PX);
    p5.fill('black');
    p5.text(
      title.text,
      TITLE_MARGIN_PX,
      0,
      APP_WIDTH - 2 * TITLE_MARGIN_PX,
      APP_HEIGHT
    );
    p5.pop();
  }

  /** The burst block: particles from each sprite the argument names. */
  burstParticles(count, look, spriteArg) {
    const view = this.particleView_();
    if (view) {
      this.particles_.burst(
        this.p5Wrapper.p5,
        look,
        count,
        burstBoxes(
          this.library.getSpriteArray(spriteArg),
          this.askFeatures_('burstOrigins') ?? null
        ),
        view
      );
    }
  }

  // The world the particles fly through: its size and gravity; null before
  // the canvas is up. With no answer from a feature the gravity is 0, which
  // the weather and the bursts treat as the default gravity (see
  // weatherGravity).
  particleView_() {
    const p5 = this.p5Wrapper.p5;
    if (!p5 || !this.library) {
      return null;
    }
    return {
      width: p5.width,
      height: p5.height,
      gravity: this.askFeatures_('gravity') ?? 0,
    };
  }

  // The view, plus what the weather lands on this frame.
  weatherScene_(view) {
    return {...view, walls: [], bodies: [], ...this.askFeatures_('solids')};
  }

  // Runs inside the paint, after the sprites, so that when a feature's
  // camera is on, the particles are drawn in world coordinates like the
  // sprites.
  stepAndDrawParticles_() {
    const view = this.particleView_();
    if (view) {
      this.particles_.stepAndDraw(this.p5Wrapper.p5, view, v =>
        this.weatherScene_(v)
      );
    }
  }

  /**
   * Freeze or resume the engine while nobody can see the playspace: the
   * draw loop stops (frame-based timing freezes with it), and the wall
   * clock that CoreLibrary's timers and at-time events read stops
   * accruing.
   * Without this the engine kept painting a hidden canvas at full rate,
   * and a game left on another tab ran its events unseen.
   */
  setDrawPaused(paused) {
    this.drawPaused_ = !!paused;
    this.applyDrawPaused_();
  }

  // Also reasserted after a rerun: a rerun builds a fresh library (whose
  // pause clock starts at zero) and turns the loop back on.
  applyDrawPaused_() {
    if (!this.p5Wrapper?.p5) {
      return;
    }
    const now = new Date().getTime();
    if (this.drawPaused_ || this.held_) {
      if (this.library && !this.library.currentPauseStartTime) {
        this.library.startPause(now);
      }
      this.p5Wrapper.setLoop(false);
    } else {
      this.library?.endPause(now);
      this.p5Wrapper.setLoop(true);
      // setLoop only marks the flag; a draw loop stopped mid-run restarts
      // only from p5.loop(), safe once setup has run.
      if (this.p5Wrapper.p5?._setupDone) {
        this.p5Wrapper.p5.loop();
      }
    }
  }

  /**
   * @override
   * Adds the scene-jump commands (exposed as interpreter globals). A fresh
   * library per (re)run is also what clears background/input events between
   * scenes.
   */
  createLibrary(args) {
    const library = super.createLibrary(args);
    // Asked once per run: the answer is fixed before the run begins.
    const backgroundDim = this.askFeatures_('backgroundDim');
    // Lab2's generated backgrounds (1024px) outresolve the canvas, unlike
    // classic's ~400px library art: resize once to the canvas's physical
    // resolution instead of CoreLibrary's logical 400. A frame (passed by a
    // feature's zoomed draw loop) draws into that rectangle instead, straight
    // from the stored resolution — a zoomed-in view needs the extra pixels a
    // one-time downsize would destroy. A feature may then dim the background
    // (see backgroundDim) with one translucent fill, before the sprites
    // draw.
    library.drawBackground = function (frame) {
      if (typeof this.background === 'string') {
        this.p5.background(this.background);
      } else {
        this.p5.background('white');
      }
      if (typeof this.background !== 'object') {
        return;
      }
      if (frame) {
        this.p5.image(
          this.background,
          frame.x,
          frame.y,
          frame.size,
          frame.size
        );
      } else {
        const size = APP_WIDTH * (this.p5._pixelDensity || 1);
        let buffer = this.background._displayBuffer;
        if (!buffer || buffer.width !== size || buffer.height !== size) {
          // A copy sized to the canvas backing: the shared preloaded image is
          // never mutated (a resize in place changed it for every other
          // consumer), and the unzoomed draw stays a same-size copy, which
          // machines without GPU acceleration need to stay cheap.
          buffer = this.background.get();
          buffer.resize(size, size);
          this.background._displayBuffer = buffer;
        }
        this.p5.image(buffer, 0, 0, APP_WIDTH, APP_HEIGHT);
      }
      if (backgroundDim) {
        this.p5.push();
        this.p5.noStroke();
        this.p5.fill(0, 0, 0, 255 * backgroundDim);
        this.p5.rect(0, 0, APP_WIDTH, APP_HEIGHT);
        this.p5.pop();
      }
    };
    const engine = this;
    // A costume name the scene-scoped preload never saw (one built
    // dynamically at runtime) decodes on demand: the sprite changes costume
    // when the decode lands, instead of p5.play throwing on the missing
    // label.
    const baseSetAnimation = library.commands.setAnimation;
    library.commands.setAnimation = function (spriteArg, animation) {
      if (engine.p5Wrapper.preloadedSprites?.[animation]) {
        return baseSetAnimation.call(this, spriteArg, animation);
      }
      engine.decodeAnimationOnDemand_(animation).then(found => {
        if (found) {
          baseSetAnimation.call(this, spriteArg, animation);
        }
      });
    };
    // Backgrounds are scene-scoped like costumes, so the same escape hatch:
    // a cold name applies when its decode lands instead of silently no-oping.
    const baseSetBackgroundImageAs = library.commands.setBackgroundImageAs;
    library.commands.setBackgroundImageAs = function (imageName) {
      if (engine.p5Wrapper.preloadedSprites?.[imageName]) {
        return baseSetBackgroundImageAs.call(this, imageName);
      }
      engine.decodeAnimationOnDemand_(imageName).then(found => {
        if (found) {
          baseSetBackgroundImageAs.call(this, imageName);
        }
      });
    };
    this.particles_.reset();
    library.commands.setWeather = kind => this.particles_.setWeather(kind);
    library.commands.burstParticles = (count, look, spriteArg) =>
      this.burstParticles(count, look, spriteArg);
    this.title_ = null;
    library.commands.showTitle = text => {
      this.title_ = {
        text: String(text),
        until: library.getUnpausedWorldTime() + TITLE_SECONDS,
      };
    };
    // Not reset per run: a restart re-runs the program, and zeroing this here
    // would let the next frame restart again immediately.
    this.lastRestartAt_ = this.lastRestartAt_ || 0;
    this.eachFeature_('startRun', library);
    // Wraps whichever draw loop the scene uses, so a captured frame is a
    // finished one: every pass drawn, nothing overdrawn. A feature's own
    // draw loop may have taken the picture already (see captureFrameIfDue).
    const drawLoop = library.commands.executeDrawLoopAndCallbacks;
    library.commands.executeDrawLoopAndCallbacks = function () {
      drawLoop.apply(this, arguments);
      engine.drawTitle_(this);
      engine.captureFrameIfDue();
      if (engine.firstFrameDue_) {
        engine.firstFrameDue_ = false;
        if (engine.holdFirstFrame_) {
          engine.held_ = true;
          engine.applyDrawPaused_();
        }
      }
    };
    // Story lanes: placement by name instead of coordinates, sized so two
    // characters share a scene; the right-lane character faces its partner
    // (generated art faces right natively).
    library.commands.makeSpriteAtPosition = (animation, position) => {
      const x = STORY_LANE_X[position] ?? STORY_LANE_X.center;
      const id = library.addSprite({
        animation,
        location: {x, y: STORY_LANE_Y},
        scale: STORY_LANE_SPRITE_SIZE,
      });
      // The right lane faces the others. A still picture is mirrored here;
      // an animated character starts its poses facing left instead
      // (updateCharacterAnimations_ sets the mirror every frame).
      if (position === 'right' && id !== undefined) {
        library.getSpriteArray({id}).forEach(sprite => {
          sprite.mirrorX(-1);
          sprite.startFacing = 'left';
        });
      }
      return id;
    };
    const playSoundFile = library.commands.playSound;
    library.commands.playSound = function (url) {
      const preset = synthPresetOf(url);
      if (preset) {
        library.soundLog.push(url);
        playPreset(preset);
        return;
      }
      return playSoundFile.call(this, url);
    };
    library.commands.playSoundEffect = (wave, pitch, length, pattern) => {
      const effect = asSoundEffect(wave, pitch, length, pattern);
      if (effect) {
        playSoundEffect(effect);
      }
    };
    // The say and think bubbles, drawn this lab's way (speechBubble.ts),
    // inside the part of the world on screen (see visibleWorld).
    library.drawSpeechBubble = (text, spriteX, spriteY, bubbleType) =>
      drawSpeechBubble(
        library.p5,
        text,
        spriteX,
        spriteY,
        bubbleType,
        this.askFeatures_('visibleWorld')
      );
    // A say block in a repeating event re-adds its bubble every frame, so
    // only a change in what the sprite says is reported.
    const addSpeechBubble = library.addSpeechBubble;
    library.addSpeechBubble = function (sprite, text) {
      const repeated = this.speechBubbles.some(
        bubble => bubble.sprite === sprite && bubble.text === text
      );
      const id = addSpeechBubble.apply(this, arguments);
      if (!repeated && engine.onSpeech) {
        engine.onSpeech(String(text));
      }
      return id;
    };
    library.commands.playMusic = channelId => {
      if (channelId && this.onPlayMusic) {
        this.onPlayMusic(String(channelId));
      }
    };
    // p5.play throws on an unknown costume name and the interpreter stops
    // there; skip the block instead and say so once.
    const knownCostume = name =>
      !!(library.p5._predefinedSpriteAnimations || {})[name];
    const missing = new Set();
    const warnMissing = name => {
      if (!missing.has(name)) {
        missing.add(name);
        console.warn(
          name
            ? `SpriteLab2: no image named ${JSON.stringify(
                name
              )} in this project; the block asking for it does nothing.`
            : 'SpriteLab2: a block has no image chosen; it does nothing.'
        );
      }
    };
    const addSprite = library.addSprite.bind(library);
    library.addSprite = opts => {
      if (opts && opts.animation && !knownCostume(opts.animation)) {
        warnMissing(opts.animation);
        return null;
      }
      const id = addSprite(opts);
      const sprite = id === undefined ? null : library.nativeSpriteMap[id];
      if (sprite) {
        // The "when touches" block calls sprite.overlap.
        const overlap = sprite.overlap.bind(sprite);
        sprite.overlap = (target, callback) => {
          const touching = this.askFeatures_('spritesTouch', sprite, target);
          if (touching === undefined) {
            return overlap(target, callback);
          }
          if (touching && callback) {
            callback(sprite, target);
          }
          return touching;
        };
      }
      return id;
    };
    const setAnimation = library.commands.setAnimation;
    library.commands.setAnimation = function (spriteArg, animation) {
      if (!knownCostume(animation)) {
        warnMissing(animation);
        return;
      }
      return setAnimation.call(this, spriteArg, animation);
    };
    library.commands.goToScene = sceneId => {
      this.triggerSceneJump_(this.onGoToScene, String(sceneId));
    };
    // The quiet window keeps a condition that still holds on the next frame
    // from restarting at frame rate.
    library.commands.restartScene = () => {
      if (Date.now() - this.lastRestartAt_ < RESTART_QUIET_MS) {
        return;
      }
      this.triggerSceneJump_(
        this.onRestartScene &&
          (() => {
            this.lastRestartAt_ = Date.now();
            this.onRestartScene();
          })
      );
    };
    getStore().dispatch(clearPrompt());
    const toChoices = (...values) =>
      values
        .filter(choice => choice !== undefined && choice !== null)
        .map(String)
        .filter(choice => choice !== '');
    const promptUser = (promptText, variableName, setterCallback, choices) => {
      library.registerPrompt(promptText, variableName, setterCallback);
      // Last prompt always wins, so we only ever have 1 active prompt unlike legacy.
      library.numActivePrompts = 1;
      getStore().dispatch(
        showPrompt({
          promptText: String(promptText ?? ''),
          variableName,
          choices,
        })
      );
    };
    library.commands.setPrompt = (promptText, variableName, setterCallback) =>
      promptUser(promptText, variableName, setterCallback);
    library.commands.setPromptWithChoices = (
      promptText,
      variableName,
      choice1,
      choice2,
      choice3,
      setterCallback
    ) => {
      const choices = toChoices(choice1, choice2, choice3);
      promptUser(
        promptText,
        variableName,
        setterCallback,
        choices.length ? choices : undefined
      );
    };
    const runId = ++this.runId_;
    this.aiSetters_ = new Map();
    // One request per variable at a time, to avoid a flood of requests at once.
    const pending = (this.aiPending_ = new Set());
    getStore().dispatch(clearAskAi());
    const isCurrentRun = () => !this.destroyed_ && runId === this.runId_;
    // Once per run, not on every pass of a block in a loop.
    let refusalShown = false;
    const canAskAi = () => {
      const refusal = askAiRefusal(getStore().getState().currentUser);
      if (refusal && !refusalShown) {
        refusalShown = true;
        getStore().dispatch(askAiFailed(refusal));
      }
      return !refusal;
    };
    let systemPrompt = '';
    library.commands.setSystemPrompt = promptText => {
      if (canAskAi()) {
        systemPrompt = String(promptText ?? '');
      }
    };
    const askAi = (variableName, setterCallback, request) => {
      if (pending.has(variableName) || !canAskAi()) {
        return;
      }
      pending.add(variableName);
      this.registerAiAnswer_(library, variableName, setterCallback);
      getStore().dispatch(askAiPending());
      request()
        .then(
          text => {
            if (!isCurrentRun()) {
              return;
            }
            this.deliverAiAnswer_(library, variableName, text);
          },
          error => {
            if (!isCurrentRun()) {
              return;
            }
            getStore().dispatch(askAiFailed(askAiErrorMessage(error)));
            console.warn(
              error instanceof AskAiError
                ? `SpriteLab2: ${error.message}.`
                : `SpriteLab2: the ask AI block got no answer (${error.message}).`
            );
          }
        )
        .finally(() => {
          pending.delete(variableName);
          if (!pending.size && isCurrentRun()) {
            getStore().dispatch(askAiAnswered());
          }
        });
    };
    library.commands.askAI = (promptText, variableName, setterCallback) =>
      askAi(variableName, setterCallback, () =>
        askAiText(String(promptText ?? ''), systemPrompt)
      );
    library.commands.askAIWithChoices = (
      promptText,
      variableName,
      choice1,
      choice2,
      choice3,
      setterCallback
    ) => {
      const question = String(promptText ?? '');
      const choices = toChoices(choice1, choice2, choice3);
      askAi(variableName, setterCallback, () =>
        choices.length
          ? askAiChoice(question, choices, systemPrompt)
          : askAiText(question, systemPrompt)
      );
    };
    return library;
  }

  registerAiAnswer_(library, variableName, setterCallback) {
    if (!variableName) {
      return;
    }
    if (library.promptVars[variableName] === undefined) {
      library.promptVars[variableName] = null;
    }
    this.aiSetters_.set(variableName, setterCallback);
  }

  deliverAiAnswer_(library, variableName, text) {
    library.promptVars[variableName] = text;
    this.aiSetters_.get(variableName)?.(text);
    library.userInputEventCallbacks[variableName]?.userCallbacks.forEach(
      callback => callback()
    );
  }

  onPromptAnswer(variableName, value) {
    getStore().dispatch(clearPrompt());
    this.library?.onPromptAnswer(variableName, value);
  }

  // Off the interpreter's step: the handler tears down the interpreter this
  // command runs in. No handler (an engine with no view wired) starts nothing.
  triggerSceneJump_(handler, ...args) {
    if (!handler) {
      return;
    }
    setTimeout(() => {
      if (!this.destroyed_ && this.beginSceneJump_()) {
        handler(...args);
      }
    }, 0);
  }

  /**
   * Freeze the interpreted program until the new scene runs, so a "when
   * touching"-style trigger can't re-fire the jump every frame while the
   * target loads; draw keeps rendering the last frame under the fade.
   * Returns false if a jump is already in flight.
   */
  beginSceneJump_() {
    if (this.sceneJumpInFlight_) {
      return false;
    }
    this.sceneJumpInFlight_ = true;
    this.stopTickTimer();
    if (this.onSceneJumpStart) {
      this.onSceneJumpStart();
    }
    return true;
  }

  /**
   * A triggered jump can't complete (unknown scene, failed fetch); resume the
   * old scene. No-op when no jump is in flight.
   */
  cancelSceneJump() {
    if (!this.sceneJumpInFlight_) {
      return;
    }
    this.sceneJumpInFlight_ = false;
    if (this.p5Wrapper.p5 && !this.isTickTimerRunning()) {
      this.startTickTimer();
    }
    if (this.onSceneJumpCancel) {
      this.onSceneJumpCancel();
    }
  }

  /**
   * P5Lab.init() minus the StudioApp/project harness: level config, helper
   * libraries, p5 wiring.
   * @param {object} levelProperties
   * @returns {Promise}
   */
  async initForLevel(levelProperties = {}) {
    const avatarUrl = this.getAvatarUrl(levelProperties.instructionsIcon);
    this.skin = {
      smallStaticAvatar: avatarUrl,
      staticAvatar: avatarUrl,
      winAvatar: avatarUrl,
      failureAvatar: avatarUrl,
    };

    const helperLibraries = levelProperties.helperLibraries || [
      'NativeSpriteLab',
    ];
    this.eachFeature_('initForLevel', levelProperties);
    this.level = {
      helperLibraries: helperLibraries.filter(
        name => !this.askFeatures_('ownsHelperLibrary', name)
      ),
      softButtons: [],
      // So the lab-owned blocks' helperCode is prepended like pool blocks'.
      sharedBlocks: [
        ...(levelProperties.sharedBlocks || []),
        ...SPRITELAB2_HELPER_CODE,
      ],
      customHelperLibrary: levelProperties.customHelperLibrary,
    };

    injectErrorHandler(
      new BlocklyModeErrorHandler(() => this.JSInterpreter, null)
    );

    this.p5Wrapper.init({
      gameLab: this,
      onExecutionStarting: this.onP5ExecutionStarting.bind(this),
      onPreload: this.onP5Preload.bind(this),
      onSetup: this.onP5Setup.bind(this),
      onDraw: this.onP5Draw.bind(this),
      spritelab: true,
    });

    await this.loadHelperLibraries(this.level.helperLibraries);
  }

  // Replicates StudioApp.loadLibrary_: source text stashed where
  // initInterpreter expects it.
  async loadHelperLibraries(names) {
    await Promise.all(
      (names || []).map(async name => {
        if (this.studioApp_.libraries[name]) {
          return;
        }
        const response = await HttpClient.get('/libraries/' + name);
        this.studioApp_.libraries[name] = await response.text();
      })
    );
  }

  setCode(code, referencedImages) {
    this.userCode = code || '';
    this.referencedImages = referencedImages || null;
  }

  /** Run the given compiled JS program from scratch (creates/recreates p5). */
  run(code, referencedImages) {
    if (code !== undefined) {
      this.setCode(code, referencedImages);
    }
    this.execute();
  }

  /**
   * Set the program and (re)run it as a live preview. First run creates p5
   * via execute(); after that it re-runs inside the existing p5 — recreating
   * p5 per edit flickers and races its own async preload callbacks.
   */
  runProgram(code, referencedImages, {holdFirstFrame = false} = {}) {
    if (this.destroyed_) {
      return;
    }
    this.holdFirstFrame_ = holdFirstFrame;
    if (code !== undefined) {
      this.setCode(code, referencedImages);
    }
    // A second execute() while the first's preload is pending crashes the
    // interpreter (getScope); defer and re-run with the latest code after.
    // The timestamp keeps an aborted run from wedging the engine.
    if (this.executeInFlight_ && Date.now() - this.executeStartedAt_ < 15000) {
      this.rerunAfterExecute_ = true;
      return;
    }
    if (this.p5Wrapper.p5 && !this.p5Wrapper.p5decrementPreload) {
      this.rerun();
    } else {
      this.executeInFlight_ = true;
      this.executeStartedAt_ = Date.now();
      this.execute();
    }
  }

  /**
   * @override
   * The base method reads the generator's nameDB_, which only exists after a
   * first init/workspaceToCode; if the engine's first run beats the Code tab
   * to compiling, it crashes and the playspace stays blank. Init the name DB
   * on a throwaway workspace first.
   */
  initInterpreter(attachDebugger) {
    if (!Blockly.JavaScript.nameDB_) {
      const scratch = new BlocklyCore.Workspace();
      try {
        Blockly.JavaScript.init(scratch);
      } finally {
        scratch.dispose();
      }
    }
    super.initInterpreter(attachDebugger);
  }

  /**
   * @override
   * p5's async preload can complete after a teardown left the interpreter
   * non-runnable; executing then crashes in getScope — skip. (runProgram
   * prevents overlap; this is the backstop.)
   */
  onP5Setup() {
    const interpreterRunnable =
      !this.JSInterpreter ||
      (this.JSInterpreter.initialized() &&
        this.JSInterpreter.interpreter.stateStack);
    if (!interpreterRunnable) {
      this.executeInFlight_ = false;
      return;
    }
    super.onP5Setup();
    // A run has begun: the next frame drawn is its first.
    this.frameCaptureArmed_ = this.frameCaptureWaiters_.length > 0;
    this.firstFrameDue_ = true;
    this.held_ = false;
    const p5 = this.p5Wrapper.p5;
    const density = Math.ceil(
      CANVAS_DENSITY_FACTOR * (window.devicePixelRatio || 1)
    );
    if (p5 && p5._renderer && p5.pixelDensity() !== density) {
      p5.pixelDensity(density);
    }
    this.executeInFlight_ = false;
    if (this.rerunAfterExecute_) {
      this.rerunAfterExecute_ = false;
      this.rerun();
    }
  }

  /**
   * Re-run the current program inside the existing p5. Serialized through a
   * queue so overlapping re-runs can't interleave across the preload await.
   */
  rerun() {
    this.rerunQueue_ = (this.rerunQueue_ || Promise.resolve()).then(() =>
      this.doRerun_()
    );
    return this.rerunQueue_;
  }

  async doRerun_() {
    if (this.destroyed_) {
      return;
    }
    stopSoundEffects();
    const p5 = this.p5Wrapper.p5;
    if (!p5) {
      this.execute();
      return;
    }
    // Preload images added since the initial execute() — the costume/
    // background commands silently no-op on unknown names. Already-loaded
    // entries are skipped and trims are cached, so re-runs are cheap.
    await this.preloadTrimmedImages_(getStore().getState().animationList);
    p5.allSprites.removeSprites();
    // removeSprites destroyed the edge sprites too; clear the handle so the
    // next edgesCollide/edgesDisplace recreates them instead of colliding
    // against dead sprites.
    p5.edges = undefined;
    if (this.JSInterpreter) {
      this.JSInterpreter.deinitialize();
    }
    this.initInterpreter(false /* attachDebugger */);
    // p5 is reused across re-runs, so re-baseline the world clock — without
    // this, "at time N" events never fire again after the first run.
    if (this.library?.commands?.resetTimer) {
      this.library.commands.resetTimer.call(this.library);
    }
    // Clear the jump gate BEFORE onP5Setup: the new scene's "when run" may
    // legitimately trigger the next jump.
    const jumpLanded = this.sceneJumpInFlight_;
    this.sceneJumpInFlight_ = false;
    this.onP5Setup();
    this.p5Wrapper.setLoop(true);
    this.applyDrawPaused_();
    // Stay frozen if "when run" already triggered the next jump.
    if (!this.sceneJumpInFlight_ && !this.isTickTimerRunning()) {
      this.startTickTimer();
    }
    if (jumpLanded && this.onSceneJumpLand) {
      this.onSceneJumpLand();
    }
  }

  /** Stop execution. */
  resetRuntime() {
    this.reset();
  }

  destroy() {
    this.destroyed_ = true;
    this.eachFeature_('destroy');
    stopSoundEffects();
    this.reset();
    getStore().dispatch(clearPrompt());
    getStore().dispatch(clearAskAi());
    this.stopTickTimer();
    this.imageWaitCancel_?.();
    this.clearLateImagesWatch_();
    this.frameCaptureArmed_ = false;
    this.settleFrameCaptures_(null);
  }

  // Backgrounds come from the Items tab, not backgrounds.json — and the base
  // preloadBackgrounds() wedges p5 forever on a failed loadImage (the preload
  // count never decrements).
  preloadLabAssets() {
    return this.preloadTrimmedSpriteImages_();
  }

  // A failed image counts as ready, since it will not arrive: the run goes
  // ahead without it.
  areAnimationsReady_() {
    const list = getStore().getState().animationList;
    return list.orderedKeys.every(key =>
      isLoadFromSourceSettled(list.propsByKey[key])
    );
  }

  whenAnimationsAreReadyOrGivenUp_() {
    if (this.areAnimationsReady_()) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer);
        unsubscribe();
        this.imageWaitCancel_ = null;
        resolve();
      };
      // destroy() settles a pending wait, so a torn-down engine can't warn
      // or arm a watch afterwards.
      this.imageWaitCancel_ = finish;
      const unsubscribe = getStore().subscribe(() => {
        if (this.areAnimationsReady_()) {
          finish();
        }
      });
      const timer = setTimeout(() => {
        finish();
        this.onImageLoadGiveUp_();
      }, IMAGE_LOAD_GRACE_MS);
    });
  }

  // After a give-up: say what is still missing, and re-run once every late
  // image has settled, if any of them loaded.
  onImageLoadGiveUp_() {
    if (this.areAnimationsReady_()) {
      // Ready and timed out in the same tick; nothing is missing.
      return;
    }
    const list = getStore().getState().animationList;
    const lateKeys = list.orderedKeys.filter(
      key => !isLoadFromSourceSettled(list.propsByKey[key])
    );
    const pending = lateKeys.map(key => list.propsByKey[key]?.name || key);
    console.warn(
      `SpriteLab2: ${pending.join(', ')} did not load within ` +
        `${IMAGE_LOAD_GRACE_MS / 1000}s; running without ` +
        `${pending.length === 1 ? 'it' : 'them'}. Check the Network tab ` +
        'for slow or stalled asset requests.'
    );
    this.clearLateImagesWatch_();
    this.lateImagesUnsubscribe_ = getStore().subscribe(() => {
      if (!this.areAnimationsReady_()) {
        return;
      }
      // A stopped tick timer may just be mid-start (a run or scene jump
      // in progress): stay subscribed, and let a preload that sees every
      // image clear this instead.
      if (this.isTickTimerRunning()) {
        this.clearLateImagesWatch_();
        const props = getStore().getState().animationList.propsByKey;
        // If every late image failed, a re-run would show nothing new.
        if (lateKeys.some(key => props[key]?.loadedFromSource)) {
          this.rerun();
        }
      }
    });
  }

  clearLateImagesWatch_() {
    this.lateImagesUnsubscribe_?.();
    this.lateImagesUnsubscribe_ = null;
  }

  // Base preloadSpriteImages_ with costume border-trimming (imageTrim.ts).
  // Only images that have loaded are handed to p5: preloading an image with
  // no data logs an error per image and adds nothing.
  async preloadTrimmedSpriteImages_() {
    await this.whenAnimationsAreReadyOrGivenUp_();
    return this.preloadTrimmedImages_(getStore().getState().animationList);
  }

  // Decode only what this scene's program references — the names its
  // compile registered (imageReferences.ts) — then preload the images whose
  // data has arrived; one without would just make p5 log an error. A jump
  // to another scene re-preloads behind its fade, and a name the compile
  // never saw (one built at runtime) decodes on demand (the setAnimation
  // wrapper in createLibrary). An uncollected program preloads everything.
  async preloadTrimmedImages_(animationList) {
    // This preload sees every image the scene can use; the watch has
    // nothing to recover.
    if (this.areAnimationsReady_()) {
      this.clearLateImagesWatch_();
    }
    this.p5Wrapper.preloadedSprites = this.preloads_;
    const scoped = this.referencedImages
      ? filterAnimationsToNames(animationList, this.referencedImages)
      : animationList;
    const preloaded = await this.p5Wrapper.preloadSpriteImages(
      loadedAnimations(
        await trimAnimationListImages(scoped, {
          keepNames: animationNames(animationList),
          upscalePixelArt: true,
        })
      ),
      {multiFrame: true}
    );
    this.pruneUnusedPreloads_(scoped);
    return preloaded;
  }

  // Frees decoded images the current scene can't reference; a later scene
  // that needs one re-decodes behind its jump fade. On-demand decodes made
  // after this survive until the next scene's preload.
  pruneUnusedPreloads_(list) {
    const sprites = this.p5Wrapper.preloadedSprites;
    if (!sprites) {
      return;
    }
    const keep = animationNames(list);
    Object.keys(sprites).forEach(name => {
      if (!keep.has(name)) {
        delete sprites[name];
      }
    });
  }

  // Decode one animation by name, mid-run: the escape hatch for a costume
  // name built dynamically, which the scene-scoped preload cannot see.
  async decodeAnimationOnDemand_(name) {
    const list = getStore().getState().animationList;
    const key = (list.orderedKeys || []).find(
      k => list.propsByKey[k]?.name === name
    );
    if (!key) {
      return false;
    }
    const single = {
      orderedKeys: [key],
      propsByKey: {[key]: list.propsByKey[key]},
    };
    await this.p5Wrapper.preloadSpriteImages(
      loadedAnimations(
        await trimAnimationListImages(single, {
          keepNames: animationNames(list),
          upscalePixelArt: true,
        })
      ),
      {multiFrame: true}
    );
    return true;
  }

  /**
   * Calls back with the canvas while the first frame of the next run is
   * being drawn, or with null if the engine is torn down first. The callback
   * must copy what it wants at once: the canvas is repainted right after.
   * Every caller waiting on the same run gets the same frame.
   */
  captureFirstFrame(onFrame) {
    this.frameCaptureWaiters_.push(onFrame);
  }

  settleFrameCaptures_(canvas) {
    const waiters = this.frameCaptureWaiters_;
    this.frameCaptureWaiters_ = [];
    waiters.forEach(onFrame => onFrame(canvas));
  }

  // The features' beforePaint must run after this frame's behaviors/events
  // but before the paint; the only seam with that timing is the paint call
  // itself.
  wrapDrawSpritesOnce_() {
    const p5 = this.p5Wrapper.p5;
    if (!p5 || p5.__slab2PaintWrapped) {
      return;
    }
    p5.__slab2PaintWrapped = true;
    const paint = p5.drawSprites.bind(p5);
    p5.drawSprites = (...args) => {
      this.eachFeature_('beforePaint');
      this.updateCharacterAnimations_();
      const painted = paint(...args);
      this.stepAndDrawParticles_();
      return painted;
    };
  }

  // Colliders here multiply width/height by `scale`, expecting them UNSCALED,
  // but a frame change on a multi-frame sheet makes p5.play re-sync them
  // pre-scaled (Sprite._syncAnimationSizes) — double-scaled bodies sink into
  // platforms. Put the unscaled sizes back before anything measures them.
  unscaleSheetSpriteSizes_() {
    if (!this.library) {
      return;
    }
    Object.values(this.library.nativeSpriteMap).forEach(sprite => {
      const animation = sprite.animation;
      if (animation && animation.images.length > 1) {
        sprite._internalWidth = animation.getWidth();
        sprite._internalHeight = animation.getHeight();
      }
    });
  }

  /**
   * Character sets (characterAnimations.ts): once the features' beforePaint
   * has run, a sprite wearing a set's sheet shows the frame for how it
   * moved — walking when it moved sideways, jumping while a player is off
   * its footing, standing otherwise — facing the way it last moved. The sheet holds every pose, so this drives the frame index
   * itself (p5.play would run the whole sheet end to end) and the sprite
   * never changes costume. A player that stops with its toes over a drop
   * holds back from the edge: the jump pose's first frame for a moment,
   * then standing; moving again re-arms it.
   */
  updateCharacterAnimations_() {
    const p5 = this.p5Wrapper.p5;
    const library = this.library;
    if (!p5 || !library) {
      return;
    }
    const list = getStore().getState().animationList;
    if (this.posesSource_ !== list) {
      this.posesSource_ = list;
      this.posesByName_ = posesByImageName(list);
    }
    if (!this.posesByName_.size) {
      return;
    }
    Object.values(library.nativeSpriteMap).forEach(sprite => {
      const poses = this.posesByName_.get(sprite.getAnimationLabel());
      const animation = sprite.animation;
      if (!poses || !animation) {
        return;
      }
      const state =
        sprite.characterState ||
        (sprite.characterState = {
          x: sprite.position.x,
          facing: sprite.startFacing || 'right',
          key: null,
          tick: 0,
          moving: false,
          teetering: false,
        });
      const dx = sprite.position.x - state.x;
      state.x = sprite.position.x;
      state.facing = nextFacing(state.facing, dx);
      const moving = isMoving(dx);
      const airborne = !!this.askFeatures_('airborne', sprite);
      if (moving || airborne) {
        state.teetering = false;
      } else if (
        state.moving &&
        this.askFeatures_('atEdge', sprite, state.facing === 'right' ? 1 : -1)
      ) {
        state.teetering = true;
      }
      state.moving = moving;
      const pick = pickPose(poses, {
        moving,
        airborne,
        teetering: state.teetering,
        facing: state.facing,
      });
      if (!pick) {
        return;
      }
      if (pick.key !== state.key) {
        state.key = pick.key;
        // A strip's walk starts on the mid-stride frame, so the first
        // step is visible the moment movement starts (see poseStartTick).
        state.tick = poseStartTick(poses, pick);
      }
      // Frames drawn facing the other way are shown mirrored; a set drawn
      // facing right only turns left this way.
      sprite.mirrorX(pick.facing === state.facing ? 1 : -1);
      // Ours to drive; p5.play must not advance it.
      animation.stop();
      let frame;
      if (pick.pose === 'jump' && airborne) {
        frame =
          pick.range.start +
          Math.min(
            jumpFrame(sprite.velocity.y, this.askFeatures_('gravity')),
            pick.range.count - 1
          );
      } else if (pick.pose === 'jump') {
        // Teetering: the falling frame, legs loose over the drop.
        frame = pick.range.start + pick.range.count - 1;
        if (state.tick + 1 >= teeterTicks(pick.range)) {
          state.teetering = false;
        }
      } else {
        frame = poseFrame(pick.range, state.tick);
        // A set without jump frames has nothing to hold back with.
        state.teetering = false;
      }
      animation.changeFrame(frame);
      state.tick++;
    });
  }

  onP5Draw() {
    this.wrapDrawSpritesOnce_();
    // Before the behaviors and events run: p5.play's pre-draw update is
    // where the sizes go wrong, and a patrol behavior probing its footing
    // with a 4px-tall sprite reads "airborne" and never checks for the
    // edge of its platform.
    this.unscaleSheetSpriteSizes_();
    super.onP5Draw();
  }

  // --- Overrides that sever the global studioApp() singleton ---

  // The base class surfaces execution errors via StudioApp workspace alerts;
  // log loudly instead — an execution error halts the program and would
  // otherwise read as a silently blank playspace.
  reactToExecutionError(msg) {
    console.error('SpriteLab2 execution error (program halted):', msg);
  }
  clearExecutionErrorWorkspaceAlert() {}

  // Classic reset() ends with preview(), re-launching the engine right after
  // teardown — a stale preload callback then fires on the discarded
  // interpreter. Reset just stops; runProgram is the only launcher.
  preview() {}
}
