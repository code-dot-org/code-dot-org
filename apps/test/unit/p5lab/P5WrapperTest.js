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
    const preload = wrapper.preloadSpriteImages(animationList, {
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

    await wrapper.preloadSpriteImages(animationList, {multiFrame: true});

    expect(fakeP5.loadImage).not.toHaveBeenCalled();
  });

  it('resolves when p5 is removed while the images load', async () => {
    const preload = wrapper.preloadSpriteImages(animationList, {
      multiFrame: true,
    });
    imageLoaded['data:still']();
    wrapper.p5 = null;
    imageLoaded['data:sheet']();
    await preload;

    expect(fakeP5.loadSpriteSheet).not.toHaveBeenCalled();
    expect(fakeP5._predefinedSpriteAnimations).toBeUndefined();
  });

  it('resolves when p5 is removed after every image has loaded', async () => {
    const preload = wrapper.preloadSpriteImages(animationList, {
      multiFrame: true,
    });
    imageLoaded['data:still']();
    imageLoaded['data:sheet']();
    wrapper.p5 = null;
    await preload;

    expect(fakeP5._predefinedSpriteAnimations).toBeUndefined();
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

    const preload = wrapper.preloadBackgrounds();
    wrapper.p5 = null;
    imagesLoaded.forEach(loaded => loaded());
    await preload;

    expect(fakeP5.loadImage).toHaveBeenCalled();
    expect(fakeP5._preloadedBackgrounds).toBeUndefined();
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
    const preload = wrapper.preloadAnimations(sheetList, false);
    imageLoaded();
    await preload;

    expect(Object.keys(fakeP5._predefinedSpriteAnimations)).toEqual(['sheet']);
  });

  it('resolves when p5 was removed before the call', async () => {
    wrapper.p5 = null;

    await wrapper.preloadAnimations(sheetList, false);

    expect(fakeP5.loadImage).not.toHaveBeenCalled();
  });

  it('resolves when p5 is removed while the images load', async () => {
    const preload = wrapper.preloadAnimations(sheetList, false);
    wrapper.p5 = null;
    imageLoaded();
    await preload;

    expect(fakeP5.loadSpriteSheet).not.toHaveBeenCalled();
  });

  it('leaves a later p5 alone when an earlier load finishes', async () => {
    const preload = wrapper.preloadAnimations(sheetList, false);
    const laterP5 = {loadSpriteSheet: jest.fn(), loadAnimation: jest.fn()};
    wrapper.p5 = laterP5;
    imageLoaded();
    await preload;

    expect(laterP5.loadSpriteSheet).not.toHaveBeenCalled();
  });
});
