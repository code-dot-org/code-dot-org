import 'whatwg-fetch';

/**
 * Import locales to jest environment
 */
import '../build/locales/en_us/common_locale.js';
import '../build/locales/en_us/applab_locale.js';
import '../build/locales/en_us/codebridge_locale.js';
import '../build/locales/en_us/javalab_locale.js';
import '../build/locales/en_us/signup_locale.js';
import '../build/locales/en_us/music_locale.js';
import '../build/locales/en_us/netsim_locale.js';
import '../build/locales/en_us/standaloneVideo_locale.js';
import '../build/locales/en_us/weblab_locale.js';
import '../build/locales/en_us/gamelab_locale.js';
import '../build/locales/en_us/poetry_locale.js';
import '../build/locales/en_us/pythonlab_locale.js';
import '../build/locales/en_us/spritelab_locale.js';
import '../build/locales/en_us/studio_locale.js';
import '../build/locales/en_us/craft_locale.js';
import '../build/locales/en_us/flappy_locale.js';
import '../build/locales/en_us/lab2_locale.js';
import '../build/locales/en_us/weblab2_locale.js';

import Adapter from '@cfaester/enzyme-adapter-react-18';
import enzyme from 'enzyme'; // eslint-disable-line no-restricted-imports
import mockFetch from 'jest-fetch-mock';
import $ from 'jquery';
import {TextEncoder, TextDecoder} from 'util';
import {TransformStream} from 'web-streams-polyfill';

enzyme.configure({adapter: new Adapter()});
window.IN_UNIT_TEST = true;
window.IN_STORYBOOK = false;
window.scrollTo = jest.fn();
Element.prototype.scrollTo = jest.fn();
window.matchMedia = jest.fn(() => ({
  matches: false,
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  addListener: jest.fn(),
  removeListener: jest.fn(),
}));
window.fetch = mockFetch;

// A class, not jest.fn: suites that call jest.resetAllMocks() would strip a mock's methods.
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

global.speechSynthesis = {
  speak: jest.fn(),
  cancel: jest.fn(),
  getVoices: jest.fn(() => []),
  addEventListener: jest.fn(),
};

Range.prototype.getBoundingClientRect = () => ({
  bottom: 0,
  height: 0,
  left: 0,
  right: 0,
  top: 0,
  width: 0,
});

Range.prototype.getClientRects = () => ({
  item: () => null,
  length: 0,
  [Symbol.iterator]: jest.fn(),
});

// jQuery visibility tests (showProjectAdminTest)
// https://github.com/jsdom/jsdom/issues/1048
window.Element.prototype.getClientRects = function () {
  var node = this;
  while (node) {
    if (node === document) {
      break;
    }
    // don't know why but style is sometimes undefined
    if (
      !node.style ||
      node.style.display === 'none' ||
      node.style.visibility === 'hidden'
    ) {
      return [];
    }
    node = node.parentNode;
  }
  const width = this.offsetWidth || this.clientWidth || 0;
  const height = this.offsetHeight || this.clientHeight || 0;
  return [{width, height}];
};

global.$ = global.jQuery = $;
global.IN_UNIT_TEST = true;

// Blockly 13 uses constructed CSSStyleSheet APIs not yet implemented in jsdom 20.
// Polyfill them so blockly_compressed.js can load without crashing.
if (typeof CSSStyleSheet !== 'undefined' && !CSSStyleSheet.prototype.replace) {
  CSSStyleSheet.prototype.replace = function () {
    return Promise.resolve(this);
  };
  CSSStyleSheet.prototype.replaceSync = function () {};
}
if (!('adoptedStyleSheets' in document)) {
  Object.defineProperty(document, 'adoptedStyleSheets', {
    configurable: true,
    get() {
      return this._adoptedStyleSheets ?? [];
    },
    set(sheets) {
      this._adoptedStyleSheets = sheets;
    },
  });
}
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder;
global.TransformStream = TransformStream;
global.PISKEL_DEVELOPMENT_MODE = 'false';

jest.mock('@cdo/apps/metrics/firehose', () => ({
  putRecord: jest.fn(),
}));
// Mock out toImage as it produces a live image relying on browser callbacks to properly instantiate.
// imageUtils' conversions are otherwise covered by the integration suite;
// jest tests of the real functions use jest.requireActual.
jest.mock('@cdo/apps/imageUtils', () => ({
  ...jest.requireActual('@cdo/apps/imageUtils'),
  toImage: jest.fn(),
  dataURIToSourceSize: jest.fn(),
}));
fetch.mockIf('/api/v1/users/current', JSON.stringify(''));
