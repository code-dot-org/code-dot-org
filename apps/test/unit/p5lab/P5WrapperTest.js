import P5Wrapper from '@cdo/apps/p5lab/P5Wrapper';
import {registerReducers, stubRedux, restoreRedux} from '@cdo/apps/redux';

const animationList = {
  orderedKeys: ['still', 'sheet'],
  propsByKey: {
    still: {name: 'still', dataURI: 'data:still'},
    sheet: {
      name: 'sheet',
      dataURI: 'data:sheet',
      frameCount: 2,
      frameSize: {x: 10, y: 10},
    },
  },
};

describe('P5Wrapper.preloadSpriteImages', () => {
  let wrapper, fakeP5, imageLoaded;

  beforeEach(() => {
    wrapper = new P5Wrapper();
    imageLoaded = {};
    fakeP5 = {
      loadImage: jest.fn((dataURI, onLoad) => {
        imageLoaded[dataURI] = () => onLoad({});
      }),
      loadSpriteSheet: jest.fn(() => ({})),
      loadAnimation: jest.fn(() => ({})),
    };
    wrapper.p5 = fakeP5;
  });

  it('gives p5 the loaded images', async () => {
    const preload = wrapper.preloadSpriteImages(fakeP5, animationList, {
      multiFrame: true,
    });
    imageLoaded['data:still']();
    imageLoaded['data:sheet']();
    await preload;

    expect(Object.keys(fakeP5._predefinedSpriteAnimations)).toEqual([
      'still',
      'sheet',
    ]);
    expect(fakeP5.loadSpriteSheet).toHaveBeenCalledTimes(1);
  });

  it('resolves when p5 was removed before the call', async () => {
    wrapper.p5 = null;

    const preload = wrapper.preloadSpriteImages(fakeP5, animationList, {
      multiFrame: true,
    });
    imageLoaded['data:still']();
    imageLoaded['data:sheet']();
    await preload;

    expect(wrapper.preloadedSprites).toEqual({});
  });

  it('keeps only the images that loaded before p5 was removed', async () => {
    const preload = wrapper.preloadSpriteImages(fakeP5, animationList, {
      multiFrame: true,
    });
    imageLoaded['data:still']();
    wrapper.p5 = null;
    imageLoaded['data:sheet']();
    await preload;

    expect(Object.keys(wrapper.preloadedSprites)).toEqual(['still']);
    expect(fakeP5.loadSpriteSheet).not.toHaveBeenCalled();
  });

  it('keeps nothing an earlier p5 loads once a later run has begun', async () => {
    const preload = wrapper.preloadSpriteImages(fakeP5, animationList, {
      multiFrame: true,
    });
    wrapper.p5 = {};
    imageLoaded['data:still']();
    imageLoaded['data:sheet']();
    await preload;

    expect(wrapper.preloadedSprites).toEqual({});
    expect(fakeP5.loadSpriteSheet).not.toHaveBeenCalled();
  });
});

describe('P5Wrapper.preloadBackgrounds', () => {
  it('resolves when p5 is removed while the images load', async () => {
    const wrapper = new P5Wrapper();
    const imagesLoaded = [];
    const fakeP5 = {
      loadImage: jest.fn((url, onLoad) => imagesLoaded.push(() => onLoad({}))),
    };
    wrapper.p5 = fakeP5;

    const preload = wrapper.preloadBackgrounds(fakeP5);
    wrapper.p5 = null;
    imagesLoaded.forEach(loaded => loaded());
    await preload;

    expect(fakeP5.loadImage).toHaveBeenCalled();
    expect(fakeP5._preloadedBackgrounds).toBe(wrapper.preloadedBackgrounds);
  });

  it('gives a later p5 the images an earlier p5 loaded', async () => {
    const wrapper = new P5Wrapper();
    const fakeP5 = {loadImage: jest.fn((url, onLoad) => onLoad({}))};
    const laterP5 = {loadImage: jest.fn()};

    await wrapper.preloadBackgrounds(fakeP5);
    await wrapper.preloadBackgrounds(laterP5);

    expect(laterP5.loadImage).not.toHaveBeenCalled();
    expect(laterP5._preloadedBackgrounds).toBe(wrapper.preloadedBackgrounds);
  });
});

describe('P5Wrapper.preloadAnimations', () => {
  const sheetList = {
    orderedKeys: ['sheet'],
    propsByKey: {sheet: animationList.propsByKey.sheet},
  };
  let wrapper, fakeP5, imageLoaded;

  beforeEach(() => {
    stubRedux();
    registerReducers({pageConstants: (state = {}) => state});
    wrapper = new P5Wrapper();
    fakeP5 = {
      loadImage: jest.fn((dataURI, onLoad) => {
        imageLoaded = onLoad;
        return {};
      }),
      loadSpriteSheet: jest.fn(() => ({})),
      loadAnimation: jest.fn(() => ({})),
    };
    wrapper.p5 = fakeP5;
  });
  afterEach(restoreRedux);

  it('gives p5 the loaded animations', async () => {
    const preload = wrapper.preloadAnimations(fakeP5, sheetList, false);
    imageLoaded();
    await preload;

    expect(Object.keys(fakeP5._predefinedSpriteAnimations)).toEqual(['sheet']);
  });

  it('resolves when p5 was removed before the call', async () => {
    wrapper.p5 = null;

    const preload = wrapper.preloadAnimations(fakeP5, sheetList, false);
    imageLoaded();
    await preload;

    expect(Object.keys(fakeP5._predefinedSpriteAnimations)).toEqual(['sheet']);
  });

  it('resolves when p5 is removed while the images load', async () => {
    const preload = wrapper.preloadAnimations(fakeP5, sheetList, false);
    wrapper.p5 = null;
    imageLoaded();
    await preload;

    expect(Object.keys(fakeP5._predefinedSpriteAnimations)).toEqual(['sheet']);
  });

  it('leaves a later p5 alone when an earlier load finishes', async () => {
    const preload = wrapper.preloadAnimations(fakeP5, sheetList, false);
    const laterP5 = {loadSpriteSheet: jest.fn(), loadAnimation: jest.fn()};
    wrapper.p5 = laterP5;
    imageLoaded();
    await preload;

    expect(laterP5.loadSpriteSheet).not.toHaveBeenCalled();
    expect(laterP5._predefinedSpriteAnimations).toBeUndefined();
  });
});

describe('P5Wrapper.startExecution', () => {
  const realP5 = window.p5;
  afterEach(() => {
    window.p5 = realP5;
  });

  it('hands the preload handler the p5 that is preloading', () => {
    const made = [];
    window.p5 = function (sketch) {
      const p5 = {
        _onblur: jest.fn(),
        registerPreloadMethod: jest.fn(),
        gamelabPreload: jest.fn(),
      };
      made.push(p5);
      sketch(p5);
    };
    const wrapper = {
      setP5FrameRate: jest.fn(),
      onExecutionStarting: jest.fn(),
      onPreload: jest.fn(() => false),
      onSetup: jest.fn(),
      onDraw: jest.fn(),
    };

    P5Wrapper.prototype.startExecution.call(wrapper);
    P5Wrapper.prototype.startExecution.call(wrapper);
    made[0].preload();

    expect(wrapper.p5).toBe(made[1]);
    expect(wrapper.onPreload).toHaveBeenCalledWith(made[0]);
    expect(made[0].gamelabPreload).toHaveBeenCalledTimes(1);
  });
});
