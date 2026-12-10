import Poetry from '@cdo/apps/p5lab/poetry/Poetry';

describe('Poetry image preloads', () => {
  let lab, p5;

  beforeEach(() => {
    p5 = {};
    lab = {
      p5Wrapper: {p5},
      preloadInstructorImage_: Promise.resolve('instructor'),
      preloadFrames_: Promise.resolve([{name: 'wood', image: 'wood image'}]),
    };
  });

  it('gives p5 the instructor image', async () => {
    await Poetry.prototype.preloadInstructorImage.call(lab);

    expect(p5._preloadedInstructorImage).toBe('instructor');
  });

  it('gives p5 the frames', async () => {
    await Poetry.prototype.preloadFrames.call(lab);

    expect(p5._preloadedFrames).toEqual({wood: 'wood image'});
  });

  it('resolves without the instructor image when p5 was removed', async () => {
    const preload = Poetry.prototype.preloadInstructorImage.call(lab);
    lab.p5Wrapper.p5 = null;

    await expect(preload).resolves.toBeUndefined();
    expect(p5._preloadedInstructorImage).toBeUndefined();
  });

  it('resolves without the frames when p5 was removed', async () => {
    const preload = Poetry.prototype.preloadFrames.call(lab);
    lab.p5Wrapper.p5 = null;

    await expect(preload).resolves.toBeUndefined();
    expect(p5._preloadedFrames).toBeUndefined();
  });
});
