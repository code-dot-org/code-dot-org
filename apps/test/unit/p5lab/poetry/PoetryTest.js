import Poetry from '@cdo/apps/p5lab/poetry/Poetry';

describe('Poetry image preloads', () => {
  let lab, p5;

  beforeEach(() => {
    p5 = {loadImage: jest.fn((url, onLoad) => onLoad(`image at ${url}`))};
    // As after reset(): the wrapper has no p5.
    lab = {p5Wrapper: {p5: null}};
  });

  it('loads the instructor image on the p5 it was given', async () => {
    await Poetry.prototype.preloadInstructorImage.call(lab, p5);

    expect(p5._preloadedInstructorImage).toBe(
      'image at /blockly/media/poetry/octiFinish.png'
    );
  });

  it('loads the frames on the p5 it was given', async () => {
    await Poetry.prototype.preloadFrames.call(lab, p5);

    expect(p5.loadImage).toHaveBeenCalledTimes(19);
    expect(p5._preloadedFrames.wood).toBe(
      'image at /blockly/media/common_images/wood.png'
    );
  });

  it('gives a later p5 the images an earlier p5 loaded', async () => {
    const laterP5 = {loadImage: jest.fn()};

    await Poetry.prototype.preloadInstructorImage.call(lab, p5);
    await Poetry.prototype.preloadFrames.call(lab, p5);
    await Poetry.prototype.preloadInstructorImage.call(lab, laterP5);
    await Poetry.prototype.preloadFrames.call(lab, laterP5);

    expect(laterP5.loadImage).not.toHaveBeenCalled();
    expect(laterP5._preloadedInstructorImage).toBe(
      p5._preloadedInstructorImage
    );
    expect(laterP5._preloadedFrames).toEqual(p5._preloadedFrames);
  });

  it('loads every image on the p5 it was given', async () => {
    lab.preloadSpriteImages_ = jest.fn();
    lab.p5Wrapper.preloadBackgrounds = jest.fn();
    lab.preloadInstructorImage = jest.fn();
    lab.preloadFrames = jest.fn();

    await Poetry.prototype.preloadLabAssets.call(lab, p5);

    expect(lab.preloadSpriteImages_).toHaveBeenCalledWith(p5);
    expect(lab.p5Wrapper.preloadBackgrounds).toHaveBeenCalledWith(p5);
    expect(lab.preloadInstructorImage).toHaveBeenCalledWith(p5);
    expect(lab.preloadFrames).toHaveBeenCalledWith(p5);
  });
});
