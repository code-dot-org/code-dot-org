import {createRoot, type Root} from 'react-dom/client';

import {isThemeModeSupported, resolveTheme} from '../themes/registry';
import {cancel as cancelSpeech} from '../utils/speech';

import constants, {Modes, OCEANS_UI_CONTAINER_ID} from './constants';
import I18n from './i18n';
import modeHelpers from './modeHelpers';
import soundLibrary from './models/soundLibrary';
import {render as renderCanvas, stopRender} from './renderer';
import {
  getState,
  setInitialState,
  setState,
  setSetStateCallback,
} from './state';
import colors from './styles/colors';
import UI from './ui';

export interface InitAllOptions {
  canvas: HTMLCanvasElement;
  backgroundCanvas: HTMLCanvasElement;
  appMode: string;
  onContinue?: () => void;
  guides?: string;
  textToSpeechLocale?: string;
  playSound: (id: string, options?: {volume?: number}) => void;
  registerSound: (descriptor: {id: string; mp3: string}) => void;
  i18n?: Record<string, (opts?: Record<string, unknown>) => string>;
  /** BCP-47 language of the strings in `i18n` (used to speak guides). */
  locale?: string;
  themeId?: string;
}

/**
 * The language of the text the lab will show.  Without translated strings
 * the lab shows its built-in English.  With them, a host that doesn't say
 * which language they're in is assumed to match the page's own language.
 */
const resolveLocale = (options: InitAllOptions): string =>
  options.locale || (options.i18n ? document.documentElement.lang : '') || 'en';

// Persist the React root and its container across re-renders.  We only
// call createRoot when the container DOM element changes (component
// unmount→remount); reusing the same root on appMode changes avoids
// React's "container already passed to createRoot" warning.
let uiRoot: Root | null = null;
let uiContainer: HTMLElement | null = null;

//
// Required in options:
//  canvas
//  backgroundCanvas
//  appMode
//  onContinue
//  guides
//
export const initAll = function (options: InitAllOptions): void {
  const {canvas, backgroundCanvas} = options;

  // A new activity or locale invalidates any utterance from the old state.
  cancelSpeech();

  canvas.width = backgroundCanvas.width = constants.canvasWidth;
  canvas.height = backgroundCanvas.height = constants.canvasHeight;

  // Pass registerSound and playSound from options to soundLibrary.
  soundLibrary.injectSoundAPIs(options);

  soundLibrary.loadSounds();

  const requestedTheme = resolveTheme(options.themeId);
  const theme = isThemeModeSupported(requestedTheme.id, options.appMode)
    ? requestedTheme
    : resolveTheme();
  const themeText = theme.text?.[resolveLocale(options)] ?? {};
  I18n.initI18n(options.i18n, themeText);
  Object.assign(colors, {
    blue: theme.colors.primary,
    teal: theme.colors.accent,
    green: theme.colors.success,
    red: theme.colors.danger,
    orange: theme.colors.warning,
    darkGrey: theme.colors.text,
    white: theme.colors.surface,
  });
  const root = document.getElementById(OCEANS_UI_CONTAINER_ID);
  if (root) {
    root.dataset.theme = theme.id;
    root.style.setProperty('--ocean-color-blue', theme.colors.primary);
    root.style.setProperty('--ocean-color-teal', theme.colors.accent);
    root.style.setProperty('--ocean-color-green', theme.colors.success);
    root.style.setProperty('--ocean-color-red', theme.colors.danger);
    root.style.setProperty('--ocean-color-orange', theme.colors.warning);
    root.style.setProperty('--ocean-color-dark-grey', theme.colors.text);
    root.style.setProperty('--ocean-color-white', theme.colors.surface);
  }

  // Set initial state for UI elements.
  setInitialState({
    currentMode: Modes.Loading,
    ...options,
    theme,
    locale: resolveLocale(options),
  });

  // Initialize our first model.
  modeHelpers.toMode(Modes.Loading);

  // Start the canvas renderer.  It will self-perpetute by calling
  // requestAnimationFrame on itself.
  renderCanvas();

  // Render the UI.
  renderUI();

  // And have the render UI handler be called every time state is set.
  setSetStateCallback(renderUI);
};

export const stopUIRerender = (): void => {
  cancelSpeech();
  clearInterval(getState().guideTypingTimer);
  setState({guideTypingTimer: undefined}, {skipCallback: true});
  stopRender();
};

function renderUI(): void {
  const container = document.getElementById(OCEANS_UI_CONTAINER_ID);
  if (!container) {
    return;
  }
  if (container !== uiContainer) {
    uiRoot = createRoot(container);
    uiContainer = container;
  }
  uiRoot?.render(<UI />);
}
